# Phase 2 integration report

The table follows the ten tasks in the integration brief. PostgreSQL integration tests and an API workflow through Vite passed. React production compilation passed. Interactive browser verification and screenshot capture remain pending.

| Task | Status | Result |
|---|---|---|
| 1. Inspect the merged repository | Completed | Confirmed both students’ work on `phase2-integration`. Existing routing already separated applicant and employer areas. The public jobs service had live and mock paths, while private pages still had placeholder handlers. |
| 2. Verify the local environment | Completed | Connected to the existing `job_board` on Homebrew PostgreSQL 17.12 at 5433. Verified a backup before applying the migration. Configured JWT signing privately, seeded two demo accounts, and verified Express and Vite proxy health. |
| 3. Authentication | Modified | Connected registration, login, account restore, logout, role redirects, and expired-token handling. Browser reload and route guards remain on the manual checklist. |
| 4. Employer job management | Modified | Connected owner-scoped create, list, edit, and soft removal. The form submits multiline requirements, available salary fields, and posting status. |
| 5. Applications | Modified | Connected applicant submission and history, employer review, and status updates. Live API validation verified duplicate and closed-job rejection. |
| 6. Profiles | Modified | Connected profile reads and writes, using a URL for the profile picture. Skills and direct uploads are outside the backend contract. |
| 7. Notifications | Modified | Connected the list, unread count, refresh, and mark-read action. PostgreSQL and the live API verified that status changes generate notifications. |
| 8. Remove mock behavior | Completed | Public search and details use live data. Removed mock job fixtures and connected formerly simulated private actions. |
| 9. Test the integrated app | API and build completed. Browser verification pending. | The 32 backend tests passed, the frontend built, and the synthetic workflow passed through the Vite proxy. The frontend has no automated test script, and Chrome access was not approved. |
| 10. Documentation and report | Completed | Added startup instructions, API guidance, an integration development log, and the checklist below. |

## Manual demonstration and screenshot checklist

Start the app using the [project README](../../README.md). Use unique accounts and a unique job title. The local [demo credentials](phase2-api.md#demonstration-accounts) can be used to demonstrate repeat sign-in. Capture the screen after each listed result appears.

- [ ] **Sign-up and login.** Register an employer with a company name, log out, and sign back in. Capture the form or dashboard after successful sign-in with the password field empty.
- [ ] **Employer jobs.** Post a job with multiline requirements, then edit its title. Capture the updated posting and requirements. Log out.
- [ ] **Public search and details.** Register an applicant, log out, and sign back in. Search for the edited title and open the posting. Capture the search results and job details.
- [ ] **Application submission and history.** Fill the optional cover letter and submit. Capture the confirmation and the application in **My Applications** with status `applied`. Reopening and reapplying should show the duplicate error.
- [ ] **Employer review.** Sign in as the employer, choose **View Applications** for the posting, and select `offer`. Capture the applicant name, cover letter, and updated status.
- [ ] **Applicant status and notifications.** Sign in as the applicant and confirm the application shows `offer`. Capture the notification and unread indicator before clicking **Mark as read**, then capture the read state.
- [ ] **Profile persistence.** Set a biography and a reachable image URL, save, and reload the tab. Capture the saved fields and image after the reload confirms the session and profile persisted.
- [ ] **Authorization.** Log out and open `/employer` to verify the login redirect. Sign in as an applicant and retry to verify the role guard. Capture the resulting page. The live API checks separately exercised cross-account denials.
- [ ] **Soft removal and history.** Sign in as the owner and remove the test posting. Capture the public search after removal, then capture the preserved applicant history marked **Posting removed**.
- [ ] **Closed-posting feedback.** On another synthetic posting, set the posting status to `closed`. Capture the detail page with the message that applications are closed.

Keep JWTs, database credentials, and private records out of the screenshots.
