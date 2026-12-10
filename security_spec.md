# Security Specification — E-Rapor Sekolah Online

## 1. Data Invariants
1. **Master RBAC & Identity Integrity**: Only users with verified Google emails (`request.auth.token.email_verified == true`) can write data. Roles (`admin`, `wali_kelas`, `guru_mapel`) are stored exclusively in `/teachers/{uid}` and `/admins/{uid}` and cannot be self-escalated.
2. **Invite-Bound Onboarding**: A non-admin teacher creating their own `/teachers/{uid}` record must reference an existing pending `/teacherInvites/{inviteId}` matching their verified `request.auth.token.email`, role, `assignedClassIds`, and `assignedSubjectIds`.
3. **PII Isolation**: Teacher email and phone numbers are isolated in `/teachers/{uid}/private/{docId}` (readable only by owner or admin) and `/teacherInvites/{inviteId}` (readable only by admin or the exact invited email).
4. **Relational Existence**: Grades and Report Summaries must reference existing `/students/{studentId}`, `/classes/{classId}`, and (for grades) `/subjects/{subjectId}` documents.
5. **Subject & Class Scope**: A `guru_mapel` can only write `/grades` for subjects in their `assignedSubjectIds`. A `wali_kelas` can only write `/reportSummaries`, `/students`, and `/grades` for classes in their `assignedClassIds`.
6. **Terminal Lock**: Grades and Report Summaries marked `status == 'final'` cannot be modified by non-admins until unlocked by an admin.
7. **Server Timestamps**: All `createdAt` and `updatedAt` fields must equal `request.time` on creation/update; `createdAt` is immutable on update.

## 2. The Dirty Dozen Adversarial Payloads
1. **Unverified Email Spoof**: User with `email_verified: false` claiming admin email `uptsdnegeribentenna@gmail.com` tries to write `/schoolConfig/main`. -> `PERMISSION_DENIED`
2. **Self-Role Escalation on Registration**: Teacher creates `/teachers/{uid}` with `role: 'admin'` without a matching admin invite. -> `PERMISSION_DENIED`
3. **Self-Role Escalation on Update**: Active `guru_mapel` updates `/teachers/{uid}` changing `role` to `'admin'` or adding `assignedSubjectIds`. -> `PERMISSION_DENIED`
4. **Shadow Ghost Field**: User includes an undocumented `isSuperUser: true` field on `/grades/{id}` creation. -> `PERMISSION_DENIED`
5. **Orphaned Grade Write**: Teacher creates `/grades/{id}` pointing to a non-existent `studentId` or `subjectId`. -> `PERMISSION_DENIED`
6. **Cross-Subject Grade Tampering**: `guru_mapel` assigned only to `pjok` attempts to write a grade for `matematika`. -> `PERMISSION_DENIED`
7. **Cross-Class Summary Tampering**: `wali_kelas` of `kelas-1a` attempts to update `/reportSummaries` for `kelas-2a`. -> `PERMISSION_DENIED`
8. **Locked Final Grade Overwrite**: Non-admin teacher attempts to overwrite a `/grades/{id}` document whose existing `status == 'final'`. -> `PERMISSION_DENIED`
9. **PII Snooping on Teacher Contact**: Teacher A attempts `get` on `/teachers/{teacherB}/private/contact`. -> `PERMISSION_DENIED`
10. **Blanket Invite Scraping**: Non-admin user runs `list` on `/teacherInvites` without filtering to their own email. -> `PERMISSION_DENIED`
11. **Path ID Poisoning**: User attempts to create `/students/{200-char-invalid-id$!}` with invalid characters/length. -> `PERMISSION_DENIED`
12. **Client-Forged Timestamp / Value Poisoning**: Teacher submits `score: 999` or `updatedAt` forged to a past timestamp instead of `request.time`. -> `PERMISSION_DENIED`
