# GEMINI.md

## ��� Project Overview
JONA (Job Opportunities & Next-step Advancement) is a multi-tenant SaaS platform built to support justice-impacted individuals from incarceration to career success. It includes resume tools, job discovery, application tracking, and AI-powered guidance. The platform is developed by Banyan Labs in partnership with Persevere and ViaPath, with Walmart grant support.

---

## ��� Technical Stack

| Layer         | Technology Used                              |
|---------------|-----------------------------------------------|
| Frontend      | Next.js (App Router), TailwindCSS             |
| Backend       | Python (scraping, enrichment, resume parsing) |
| Database      | PostgreSQL via Supabase                      |
| Auth          | Supabase Auth (role-based access)            |
| Automation    | N8N (job scraping, alerts, enrichment)       |
| Hosting       | Coolify on AWS                               |
| DevOps        | GitHub Actions (CI/CD), dynamic SSR routes   |
| AI Tools      | Gemini CLI, resume match scoring, cover letters |
| Admin Tools   | Supabase Admin SDK, custom dashboards        |

---

## ��� Role-Based Access

- **Admin**: Resume dashboard, user management, analytics
- **Graduate**: Resume upload, job search, application tracking
- **Employer**: (Planned) Job posting, dashboard, analytics
- **Case Manager**: (Planned) Data import, participant tracking

---

## ✅ Completed Features

- Resume upload, parsing, and match scoring
- Admin dashboard for resumes and users
- Job scraper prototype (Indeed)
- Supabase-based auth and role checks
- Dynamic server components with SSR
- API routes for users and resumes

---

## ��� In Progress

- Employer dashboard and job posting UI
- Graduate onboarding flow and training materials
- Application tracking and analytics
- AWS staging and production setup via Coolify
- AI cover letter builder and job recommendations

---

## ��� Not Started

- Data import tools for case managers
- Second-chance employer designation and filtering
- Tax credit eligibility tagging and analytics
- End-to-end testing and performance QA
- Walmart grant reporting visuals and documentation

---

## ��� AI & Automation Scope

- Resume match scoring (live)
- Cover letter generation (planned)
- Smart job recommendations (planned)
- N8N automation for scraping and alerts (partial)

---

## ��� Sprint Allocation

| Phase        | Timeline     | Goals                                      |
|--------------|--------------|--------------------------------------------|
| Weeks 1–3    | Infra + Data | Hosting, resume parsing, job scraping      |
| Weeks 4–5    | Employer UI  | Role creation, job posting, dashboards     |
| Weeks 6–7    | Graduate UX  | Onboarding, feedback, training             |
| Weeks 8–9    | QA + Launch  | Testing, reporting, Walmart deliverables   |

---

## ��� Example Gemini Prompts

- `"Review resume parsing logic for edge cases"`
- `"Suggest improvements to admin resume dashboard"`
- `"Generate onboarding script for new employer role"`
- `"Refactor job scraper to support ZipRecruiter"`# GEMINI.md

