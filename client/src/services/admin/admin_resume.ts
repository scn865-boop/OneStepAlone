'use server';

import { getSupabaseAdmin } from "@/lib/supabase/supabaseAdmin";
import type { Json } from "@/types/database";

export interface AdminResume {
  id: string;
  user_id: string | null;
  file_path: string | null;
  file_size: number | null;
  resume_type: string | null;
  active: boolean | null;
  created_at: string | null;
  updated_at: string | null;
  resume_text?: string | null;
  raw_text?: string | null;
  clean_text?: string | null;
  file_name?: string | null;
  file_type?: string | null;
  is_default?: boolean | null;
  status?: string | null;
  applications_sent?: number | null;
  uploaded_date?: string | null;
  experience_years?: number | null;
  education?: string | null;
  skills?: string[] | null;
  match_score?: number | null;
  parsed_content?: Json | null;
  original_filename?: string | null;
  user_email?: string;
  user_name?: string;
}

// Helper to safely parse skills
function parseSkills(skills: unknown): string[] | null {
  if (Array.isArray(skills)) {
    return skills.filter(s => typeof s === 'string');
  }
  if (typeof skills === 'string') {
    return skills.split(',').map(s => s.trim()).filter(Boolean);
  }
  return null;
}

// Helper to safely handle parsed content
function handleParsedContent(content: unknown): Json | null {
  if (content === null || content === undefined) {
    return null;
  }
  // If it's already a valid JSON type, return it
  if (typeof content === 'string' || typeof content === 'number' || typeof content === 'boolean') {
    return content;
  }
  if (Array.isArray(content)) {
    return content as Json;
  }
  if (typeof content === 'object') {
    return content as Json;
  }
  return null;
}

export async function getAllResumes(filters?: { 
  search?: string; 
  status?: string;
}): Promise<AdminResume[]> {
  const supabaseAdmin = await getSupabaseAdmin();
  const { search, status } = filters || {};

  try {
    console.log("🔍 Fetching all resumes with admin client...");

    let query = supabaseAdmin
      .from("resumes")
      .select("*")
      .order("created_at", { ascending: false });

    if (search) {
      query = query.or(`file_name.ilike.%${search}%,original_filename.ilike.%${search}%`);
    }
    
    if (status && status !== "all") {
      query = query.eq("status", status);
    }

    const { data: resumesData, error: resumesError } = await query;

    if (resumesError) {
      console.error("Error fetching resumes:", resumesError);
      throw resumesError;
    }

    console.log(`✅ Fetched ${resumesData?.length || 0} resumes`);

    // Get unique user IDs
    const userIds = [...new Set(
      resumesData?.map(r => r.user_id).filter((id): id is string => !!id) || []
    )];

    const usersMap = new Map<string, { email: string; name: string }>();

    // Fetch user information
    if (userIds.length > 0) {
      try {
        const { data: profilesData } = await supabaseAdmin
          .from("user_profiles")
          .select("id, full_name, email")
          .in("id", userIds);

        profilesData?.forEach(profile => {
          usersMap.set(profile.id, {
            email: profile.email || "Unknown",
            name: profile.full_name || "Unknown",
          });
        });

        // Fetch missing users from auth
        const missingUserIds = userIds.filter(id => !usersMap.has(id));

        for (const userId of missingUserIds) {
          try {
            const { data: { user } } = await supabaseAdmin.auth.admin.getUserById(userId);
            if (user) {
              usersMap.set(userId, {
                email: user.email || "Unknown",
                name: user.user_metadata?.full_name || "Unknown",
              });
            }
          } catch (err) {
            console.warn(`Could not fetch user ${userId}:`, err);
            usersMap.set(userId, { email: "Unknown", name: "Unknown" });
          }
        }
      } catch (err) {
        console.warn("Error fetching user data:", err);
      }
    }

    return (resumesData || []).map(resume => ({
      ...resume,
      skills: parseSkills(resume.skills),
      parsed_content: handleParsedContent(resume.parsed_content),
      user_email: usersMap.get(resume.user_id || "")?.email || "Unknown",
      user_name: usersMap.get(resume.user_id || "")?.name || "Unknown",
      original_filename: resume.original_filename || resume.file_name,
      uploaded_date: resume.created_at,
    }));
  } catch (error) {
    console.error("Error in getAllResumes:", error);
    throw new Error("Failed to fetch resumes: " + (error instanceof Error ? error.message : String(error)));
  }
}

export async function getResumeById(id: string): Promise<AdminResume | null> {
  const supabaseAdmin = await getSupabaseAdmin();

  try {
    const { data, error } = await supabaseAdmin
      .from("resumes")
      .select("*")
      .eq("id", id)
      .single();

    if (error || !data) {
      console.error("Error fetching resume:", error);
      return null;
    }

    let userInfo = { email: "Unknown", name: "Unknown" };
    if (data.user_id) {
      try {
        // Try user_profiles first
        const { data: profile } = await supabaseAdmin
          .from("user_profiles")
          .select("full_name, email")
          .eq("id", data.user_id)
          .single();

        if (profile) {
          userInfo = {
            email: profile.email || "Unknown",
            name: profile.full_name || "Unknown",
          };
        } else {
          // Fallback to auth
          const { data: { user } } = await supabaseAdmin.auth.admin.getUserById(data.user_id);
          if (user) {
            userInfo = {
              email: user.email || "Unknown",
              name: user.user_metadata?.full_name || "Unknown",
            };
          }
        }
      } catch (err) {
        console.warn("Could not fetch user info:", err);
      }
    }

    return {
      ...data,
      skills: parseSkills(data.skills),
      parsed_content: handleParsedContent(data.parsed_content),
      user_email: userInfo.email,
      user_name: userInfo.name,
      original_filename: data.original_filename || data.file_name,
      uploaded_date: data.created_at,
    };
  } catch (error) {
    console.error("Error in getResumeById:", error);
    return null;
  }
}
  
export async function deleteResume(id: string): Promise<boolean> {
  try {
    const supabaseAdmin = await getSupabaseAdmin();
    
    // First check if resume exists
    const { data: existing } = await supabaseAdmin
      .from("resumes")
      .select("id")
      .eq("id", id)
      .single();

    if (!existing) {
      console.error("Resume not found:", id);
      return false;
    }

    // Delete the resume
    const { error } = await supabaseAdmin
      .from("resumes")
      .delete()
      .eq("id", id);

    if (error) {
      console.error("Error deleting resume:", error);
      return false;
    }

    console.log("✅ Successfully deleted resume:", id);
    return true;
  } catch (error) {
    console.error("Error in deleteResume:", error);
    return false;
  }
}

export async function getResumesByUser(userId: string): Promise<AdminResume[]> {
  const supabaseAdmin = await getSupabaseAdmin();

  try {
    const { data, error } = await supabaseAdmin
      .from("resumes")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error fetching user resumes:", error);
      return [];
    }

    let userInfo = { email: "Unknown", name: "Unknown" };
    try {
      const { data: profile } = await supabaseAdmin
        .from("user_profiles")
        .select("full_name, email")
        .eq("id", userId)
        .single();

      if (profile) {
        userInfo = {
          email: profile.email || "Unknown",
          name: profile.full_name || "Unknown",
        };
      } else {
        const { data: { user } } = await supabaseAdmin.auth.admin.getUserById(userId);
        if (user) {
          userInfo = {
            email: user.email || "Unknown",
            name: user.user_metadata?.full_name || "Unknown",
          };
        }
      }
    } catch (err) {
      console.warn("Could not fetch user info:", err);
    }

    return (data || []).map(resume => ({
      ...resume,
      skills: parseSkills(resume.skills),
      parsed_content: handleParsedContent(resume.parsed_content),
      user_email: userInfo.email,
      user_name: userInfo.name,
      original_filename: resume.original_filename || resume.file_name,
      uploaded_date: resume.created_at,
    }));
  } catch (error) {
    console.error("Error in getResumesByUser:", error);
    return [];
  }
}

export async function getResumes(
  page = 1,
  search = "",
  status = "all"
): Promise<{ 
  resumes: AdminResume[]; 
  total: number; 
  page: number; 
  limit: number; 
}> {
  try {
    // Fetch all resumes with filters
    const allResumes = await getAllResumes({ search, status });

    // Apply additional filtering if needed
    let filtered = allResumes;
    
    if (search) {
      const searchLower = search.toLowerCase();
      filtered = filtered.filter(
        (resume) =>
          resume.file_name?.toLowerCase().includes(searchLower) ||
          resume.original_filename?.toLowerCase().includes(searchLower) ||
          resume.user_email?.toLowerCase().includes(searchLower) ||
          resume.user_name?.toLowerCase().includes(searchLower)
      );
    }
    
    if (status !== "all") {
      filtered = filtered.filter((resume) => resume.status === status);
    }

    // Paginate results
    const limit = 20;
    const offset = (page - 1) * limit;
    const paginated = filtered.slice(offset, offset + limit);

    return {
      resumes: paginated,
      total: filtered.length,
      page,
      limit,
    };
  } catch (error) {
    console.error("Error in getResumes:", error);
    throw error;
  }
}// 'use server';

// import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
// import { getAdminBaseURL } from "@/services/base";

// export interface AdminResume {
//   id: string;
//   user_id: string | null;
//   file_path: string | null;
//   file_size: number | null;
//   resume_type: string | null;
//   active: boolean | null;
//   created_at: string | null;
//   updated_at: string | null;
//   resume_text?: string | null;
//   raw_text?: string | null;
//   clean_text?: string | null;
//   file_name?: string | null;
//   file_type?: string | null;
//   is_default?: boolean | null;
//   status?: string | null;
//   applications_sent?: number | null;
//   uploaded_date?: string | null;
//   experience_years?: number | null;
//   education?: string | null;
//   skills?: string[] | null;
//   match_score?: number | null;
// parsed_content?: unknown | null;// Changed to 'any' to handle Json type
//   original_filename?: string | null;
//   user_email?: string;
//   user_name?: string;
// }

// export async function getAllResumes(filters?: { search?: string; status?: string }): Promise<AdminResume[]> {
//   const supabaseAdmin = await getSupabaseAdmin();
//   const { search, status } = filters || {};

//   try {
//     console.log("🔍 Fetching all resumes with admin client...");

//     let query = supabaseAdmin
//       .from("resumes")
//       .select(`
//         id,
//         user_id,
//         file_path,
//         file_size,
//         resume_type,
//         active,
//         created_at,
//         updated_at,
//         resume_text,
//         raw_text,
//         clean_text,
//         file_name,
//         file_type,
//         is_default,
//         status,
//         applications_sent,
//         uploaded_date,
//         experience_years,
//         education,
//         skills,
//         match_score,
//         parsed_content,
//         original_filename
//       `)
//       .order("created_at", { ascending: false });

//     if (search) {
//       query = query.ilike("file_name", `%${search}%`);
//     }
//     if (status && status !== "all") {
//       query = query.eq("status", status);
//     }

//     const { data: resumesData, error: resumesError } = await query;

//     if (resumesError) {
//       console.error("Error fetching resumes:", resumesError);
//       throw resumesError;
//     }

//     console.log(`✅ Fetched ${resumesData?.length || 0} resumes`);

//     const userIds = [...new Set(
//       resumesData?.map(r => r.user_id).filter((id): id is string => !!id) || []
//     )];

//     const usersMap = new Map<string, { email: string; name: string }>();

//     if (userIds.length > 0) {
//       try {
//         const { data: profilesData } = await supabaseAdmin
//           .from("user_profiles")
//           .select("id, full_name, email")
//           .in("id", userIds);

//         profilesData?.forEach(profile => {
//           usersMap.set(profile.id, {
//             email: profile.email || "Unknown",
//             name: profile.full_name || "Unknown",
//           });
//         });

//         const missingUserIds = userIds.filter(id => !usersMap.has(id));

//         for (const userId of missingUserIds) {
//           try {
//             const { data: { user } } = await supabaseAdmin.auth.admin.getUserById(userId);
//             if (user) {
//               usersMap.set(userId, {
//                 email: user.email || "Unknown",
//                 name: user.user_metadata?.full_name || "Unknown",
//               });
//             }
//           } catch (err) {
//             console.warn(`Could not fetch user ${userId}:`, err);
//             usersMap.set(userId, { email: "Unknown", name: "Unknown" });
//           }
//         }
//       } catch (err) {
//         console.warn("Error fetching user data:", err);
//       }
//     }

//     return (resumesData || []).map(resume => ({
//       ...resume,
//       skills: typeof resume.skills === 'string' 
//         ? resume.skills.split(',').map((s: string) => s.trim()) 
//         : resume.skills,
//       parsed_content: typeof resume.parsed_content === 'object' 
//         ? JSON.stringify(resume.parsed_content)
//         : resume.parsed_content,
//       user_email: usersMap.get(resume.user_id || "")?.email || "Unknown",
//       user_name: usersMap.get(resume.user_id || "")?.name || "Unknown",
//     }));
//   } catch (error) {
//     console.error("Error in getAllResumes:", error);
//     throw new Error("Failed to fetch resumes: " + (error instanceof Error ? error.message : String(error)));
//   }
// }

// export async function getResumeById(id: string): Promise<AdminResume | null> {
//   const supabaseAdmin = await getSupabaseAdmin();

//   try {
//     const { data, error } = await supabaseAdmin
//       .from("resumes")
//       .select(`
//         id,
//         user_id,
//         file_path,
//         file_size,
//         resume_type,
//         active,
//         created_at,
//         updated_at,
//         resume_text,
//         raw_text,
//         clean_text,
//         file_name,
//         file_type,
//         is_default,
//         status,
//         applications_sent,
//         uploaded_date,
//         experience_years,
//         education,
//         skills,
//         match_score,
//         parsed_content,
//         original_filename
//       `)
//       .eq("id", id)
//       .single();

//     if (error || !data) {
//       console.error("Error fetching resume:", error);
//       return null;
//     }

//     let userInfo = { email: "Unknown", name: "Unknown" };
//     if (data.user_id) {
//       try {
//         const { data: { user } } = await supabaseAdmin.auth.admin.getUserById(data.user_id);
//         if (user) {
//           userInfo = {
//             email: user.email || "Unknown",
//             name: user.user_metadata?.full_name || "Unknown",
//           };
//         }
//       } catch (err) {
//         console.warn("Could not fetch user info:", err);
//       }
//     }

//     return {
//       ...data,
//       skills: typeof data.skills === 'string' 
//         ? data.skills.split(',').map((s: string) => s.trim()) 
//         : data.skills,
//       parsed_content: typeof data.parsed_content === 'object' 
//         ? JSON.stringify(data.parsed_content)
//         : data.parsed_content,
//       user_email: userInfo.email,
//       user_name: userInfo.name,
//     };
//   } catch (error) {
//     console.error("Error in getResumeById:", error);
//     return null;
//   }
// }
  
// export async function deleteResume(id: string): Promise<boolean> {
//   try {
//     const baseURL = await getAdminBaseURL();
//     const response = await fetch(`${baseURL}/resumes/${id}`, {
//       method: "DELETE",
//     });
//     if (response.ok) return true;
//   } catch {
//     console.warn("API endpoint unavailable, falling back to direct DB queries");
//   }

//   try {
//     const supabaseAdmin = await getSupabaseAdmin();
//     const { error } = await supabaseAdmin
//       .from("resumes")
//       .delete()
//       .eq("id", id);

//     if (error) {
//       console.error("Error deleting resume:", error);
//       return false;
//     }

//     return true;
//   } catch (error) {
//     console.error("Error in deleteResume:", error);
//     return false;
//   }
// }

// export async function getResumesByUser(userId: string): Promise<AdminResume[]> {
//   const supabaseAdmin = await getSupabaseAdmin();

//   try {
//     const { data, error } = await supabaseAdmin
//       .from("resumes")
//       .select(`
//         id,
//         user_id,
//         file_path,
//         file_size,
//         resume_type,
//         active,
//         created_at,
//         updated_at,
//         resume_text,
//         raw_text,
//         clean_text,
//         file_name,
//         file_type,
//         is_default,
//         status,
//         applications_sent,
//         uploaded_date,
//         experience_years,
//         education,
//         skills,
//         match_score,
//         parsed_content,
//         original_filename
//       `)
//       .eq("user_id", userId)
//       .order("created_at", { ascending: false });

//     if (error) {
//       console.error("Error fetching user resumes:", error);
//       return [];
//     }

//     let userInfo = { email: "Unknown", name: "Unknown" };
//     try {
//       const { data: { user } } = await supabaseAdmin.auth.admin.getUserById(userId);
//       if (user) {
//         userInfo = {
//           email: user.email || "Unknown",
//           name: user.user_metadata?.full_name || "Unknown",
//         };
//       }
//     } catch (err) {
//       console.warn("Could not fetch user info:", err);
//     }

//     return (data || []).map(resume => ({
//       ...resume,
//       skills: typeof resume.skills === 'string' 
//         ? resume.skills.split(',').map((s: string) => s.trim()) 
//         : resume.skills,
//       parsed_content: typeof resume.parsed_content === 'object' 
//         ? JSON.stringify(resume.parsed_content)
//         : resume.parsed_content,
//       user_email: userInfo.email,
//       user_name: userInfo.name,
//     }));
//   } catch (error) {
//     console.error("Error in getResumesByUser:", error);
//     return [];
//   }
// }

// export async function getResumes(
//   page = 1,
//   search = "",
//   status = "all"
// ): Promise<{ 
//   resumes: AdminResume[]; 
//   total: number; 
//   page: number; 
//   limit: number; 
// }> {
//   try {
//     // Try API endpoint first
//     const baseURL = await getAdminBaseURL();
//     const params = new URLSearchParams({
//       page: page.toString(),
//       limit: "20",
//       ...(search && { search }),
//       ...(status !== "all" && { status }),
//     });

//     const response = await fetch(`${baseURL}/resumes?${params}`);
//     if (response.ok) {
//       return response.json();
//     }
//   } catch {
//     console.warn("API endpoint unavailable, falling back to direct DB queries");
//   }

//   // Fallback to direct queries
//   const allResumes = await getAllResumes({ search, status });

//   let filtered = allResumes;
  
//   if (search) {
//     const searchLower = search.toLowerCase();
//     filtered = filtered.filter(
//       (resume) =>
//         resume.file_name?.toLowerCase().includes(searchLower) ||
//         resume.user_email?.toLowerCase().includes(searchLower) ||
//         resume.user_name?.toLowerCase().includes(searchLower)
//     );
//   }
  
//   if (status !== "all") {
//     filtered = filtered.filter((resume) => resume.status === status);
//   }

//   const limit = 20;
//   const offset = (page - 1) * limit;
//   const paginated = filtered.slice(offset, offset + limit);

//   return {
//     resumes: paginated,
//     total: filtered.length,
//     page,
//     limit,
//   };
// }