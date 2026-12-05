# Database Schema

The following schema is proposed for future Supabase migrations. No remote database migration is executed in Phase 4.

## Tables

profiles, subjects, topics, materials, material_chunks, questions, quizzes, quiz_questions, quiz_attempts, quiz_attempt_answers, mock_exams, exam_attempts, exam_attempt_answers, flashcards, flashcard_reviews, mistakes, learning_progress, study_plans, study_sessions, ai_conversations, ai_messages, ai_usage_logs, ai_cache, and activity_logs.

## Phase 6 review tables

- `subjects`: owner-linked custom subjects with description, color, archive state, timestamps.
- `topics`: subject-owned topic/subtopic records.
- `materials`: owner-linked books or personal text, private storage metadata, processing status.
- `material_sections`: owner-linked chapters or coverage ranges, separate PDF and printed-page fields.
- `material_chunks`: extracted text chunks tied to materials and sections, preserving PDF page numbers.
- `review_sessions`: owner-linked saved drafts and future generation results, with format, difficulty, timing, language, and count preferences.
- `review_session_sources`: owner-linked coverage references to subjects, materials, sections, topics, and optional PDF ranges.

Every private table uses RLS and explicit owner roles. Migration `202612020002_review_workspace.sql` also revokes broad table access and grants only needed CRUD operations to authenticated users. Private Storage bucket `review-materials` is owner-path isolated.

## Phase 7 AI tables

Local migration `202612020004_ai_generation.sql` maps to the already-applied Testing record `20261202161137 — phase7_ai_generation_corrected`. The Phase 11 local reconciliation corrected four outer PL/pgSQL function terminators to match the supplied normalized remote fingerprints; this is a local source correction, not an instruction to reapply or push the migration.


- `ai_generation_jobs`: owner-linked generation lifecycle and source/configuration fingerprints.
- `generated_questions`: owner-linked question payloads without direct answer-key exposure.
- `generated_question_answers`: insert/delete-only answer payload storage for the authenticated owner; no `SELECT` grant.
- `ai_usage_logs`: persistent reservation and settlement records.
- `ai_provider_usage`: provider-specific usage units and periods.
- `ai_cache`: owner-isolated, source/configuration-keyed generated payload cache with answer-key rejection and source-change invalidation.
- `ai_quota_config`: server-configured application limits and reservation timeout. It has no authenticated grants.
- Protected question answers must be stored separately; generated question payloads are an explicit public allowlist.
- Generation jobs bind a reservation to owner and review session, and provider attempts receive unique IDs.

Authenticated roles have `SELECT` only for owner-readable AI records. Mutations use service-role-only RPCs. Answer-key rows have no authenticated `SELECT`, insert, update, or delete grant.

## Rules

- Profiles reference Supabase auth users with unique user IDs.
- User-owned records use `owner_id` or `user_id` foreign keys.
- Timestamps use `created_at`, `updated_at`, and records needing deletion use `deleted_at` or cascade policies intentionally documented per relationship.
- Index foreign keys and frequently filtered columns.
- Enable RLS on private tables and require `auth.uid() = owner_id` for CRUD where applicable.
- Storage objects for review materials remain private and are authorized by ownership metadata.
