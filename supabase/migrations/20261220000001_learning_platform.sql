-- Meya Meya learning domain. Run after 001_create_profiles.sql.
-- Additive migration: existing profiles and data are preserved.
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check CHECK (role IN ('student', 'teacher', 'parent', 'admin'));
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS guardian_name TEXT NOT NULL DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS guardian_email TEXT NOT NULL DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS guardian_phone TEXT NOT NULL DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS requested_role TEXT NOT NULL DEFAULT 'student';

CREATE OR REPLACE FUNCTION public.my_role() RETURNS TEXT LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, role, requested_role, guardian_name, guardian_email, guardian_phone)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
    COALESCE(NEW.email, ''),
    CASE WHEN COALESCE(NEW.raw_user_meta_data ->> 'role', 'student') = 'teacher' THEN 'teacher' ELSE 'student' END,
    COALESCE(NEW.raw_user_meta_data ->> 'requested_role', COALESCE(NEW.raw_user_meta_data ->> 'role', 'student')),
    COALESCE(NEW.raw_user_meta_data ->> 'guardian_name', ''),
    COALESCE(NEW.raw_user_meta_data ->> 'guardian_email', ''),
    COALESCE(NEW.raw_user_meta_data ->> 'guardian_phone', '')
  );
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS public.subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name TEXT NOT NULL, name_ar TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '', created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  teacher_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT, title TEXT NOT NULL,
  title_ar TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '', is_published BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.lessons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL, title_ar TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '', position INTEGER NOT NULL DEFAULT 0,
  video_provider TEXT NOT NULL DEFAULT 'none' CHECK (video_provider IN ('none', 'google_drive', 'bunny', 'cloudflare')),
  video_file_id TEXT, video_file_name TEXT, video_mime_type TEXT, video_size_bytes BIGINT, video_duration_seconds INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), lesson_id UUID NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
  title TEXT NOT NULL, title_ar TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL DEFAULT 'pdf',
  storage_provider TEXT NOT NULL DEFAULT 'google_drive', storage_file_id TEXT, storage_file_name TEXT, mime_type TEXT,
  size_bytes BIGINT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (course_id, student_id)
);
CREATE TABLE IF NOT EXISTS public.assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  lesson_id UUID REFERENCES public.lessons(id) ON DELETE SET NULL, title TEXT NOT NULL, title_ar TEXT NOT NULL DEFAULT '',
  instructions TEXT NOT NULL DEFAULT '', due_at TIMESTAMPTZ, max_score NUMERIC(6,2) NOT NULL DEFAULT 100,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), assignment_id UUID NOT NULL REFERENCES public.assignments(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE, answer_text TEXT NOT NULL DEFAULT '',
  attachment_file_id TEXT, submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(), score NUMERIC(6,2), feedback TEXT,
  graded_at TIMESTAMPTZ, UNIQUE (assignment_id, student_id)
);
CREATE TABLE IF NOT EXISTS public.exams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL, title_ar TEXT NOT NULL DEFAULT '', starts_at TIMESTAMPTZ, ends_at TIMESTAMPTZ,
  duration_minutes INTEGER NOT NULL DEFAULT 30, max_score NUMERIC(6,2) NOT NULL DEFAULT 100, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.grades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  course_id UUID REFERENCES public.courses(id) ON DELETE CASCADE, exam_id UUID REFERENCES public.exams(id) ON DELETE CASCADE,
  assignment_id UUID REFERENCES public.assignments(id) ON DELETE CASCADE, score NUMERIC(6,2) NOT NULL, max_score NUMERIC(6,2) NOT NULL,
  feedback TEXT NOT NULL DEFAULT '', graded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (exam_id IS NOT NULL OR assignment_id IS NOT NULL)
);
CREATE TABLE IF NOT EXISTS public.announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  course_id UUID REFERENCES public.courses(id) ON DELETE CASCADE, title TEXT NOT NULL, title_ar TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '', body_ar TEXT NOT NULL DEFAULT '', published_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.student_progress (
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE, lesson_id UUID NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
  completed BOOLEAN NOT NULL DEFAULT FALSE, watched_seconds INTEGER NOT NULL DEFAULT 0, updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, lesson_id)
);
CREATE TABLE IF NOT EXISTS public.parent_children (
  parent_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE, child_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (parent_id, child_id), CHECK (parent_id <> child_id)
);

CREATE INDEX IF NOT EXISTS idx_courses_teacher ON public.courses(teacher_id);
CREATE INDEX IF NOT EXISTS idx_lessons_course_position ON public.lessons(course_id, position);
CREATE INDEX IF NOT EXISTS idx_enrollments_student ON public.enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_progress_student ON public.student_progress(student_id);
CREATE INDEX IF NOT EXISTS idx_parent_children_parent ON public.parent_children(parent_id);

ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY; ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lessons ENABLE ROW LEVEL SECURITY; ALTER TABLE public.materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY; ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY; ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grades ENABLE ROW LEVEL SECURITY; ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_progress ENABLE ROW LEVEL SECURITY; ALTER TABLE public.parent_children ENABLE ROW LEVEL SECURITY;

CREATE POLICY subjects_read ON public.subjects FOR SELECT TO authenticated USING (true);
CREATE POLICY courses_read ON public.courses FOR SELECT TO authenticated USING (
  is_published OR teacher_id = auth.uid() OR public.my_role() = 'admin' OR
  EXISTS (SELECT 1 FROM public.enrollments e WHERE e.course_id = id AND e.student_id = auth.uid()) OR
  EXISTS (SELECT 1 FROM public.parent_children pc JOIN public.enrollments e ON e.student_id = pc.child_id WHERE pc.parent_id = auth.uid() AND e.course_id = id)
);
CREATE POLICY courses_teacher_write ON public.courses FOR ALL TO authenticated USING (teacher_id = auth.uid() OR public.my_role() = 'admin') WITH CHECK (teacher_id = auth.uid() OR public.my_role() = 'admin');
CREATE POLICY lessons_read ON public.lessons FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.courses c WHERE c.id = course_id AND (c.is_published OR c.teacher_id = auth.uid() OR public.my_role() = 'admin' OR EXISTS (SELECT 1 FROM public.enrollments e WHERE e.course_id = c.id AND e.student_id = auth.uid()))));
CREATE POLICY lessons_teacher_write ON public.lessons FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.courses c WHERE c.id = course_id AND (c.teacher_id = auth.uid() OR public.my_role() = 'admin'))) WITH CHECK (EXISTS (SELECT 1 FROM public.courses c WHERE c.id = course_id AND (c.teacher_id = auth.uid() OR public.my_role() = 'admin')));
CREATE POLICY materials_read ON public.materials FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.lessons l WHERE l.id = lesson_id));
CREATE POLICY enrollments_read ON public.enrollments FOR SELECT TO authenticated USING (student_id = auth.uid() OR public.my_role() IN ('teacher','admin'));
CREATE POLICY progress_owner ON public.student_progress FOR ALL TO authenticated USING (student_id = auth.uid()) WITH CHECK (student_id = auth.uid());
CREATE POLICY parent_links_read ON public.parent_children FOR SELECT TO authenticated USING (parent_id = auth.uid() OR child_id = auth.uid() OR public.my_role() = 'admin');
CREATE POLICY assignments_read ON public.assignments FOR SELECT TO authenticated USING (true);
CREATE POLICY submissions_access ON public.submissions FOR ALL TO authenticated USING (student_id = auth.uid() OR public.my_role() IN ('teacher','admin')) WITH CHECK (student_id = auth.uid() OR public.my_role() IN ('teacher','admin'));
CREATE POLICY exams_read ON public.exams FOR SELECT TO authenticated USING (true);
CREATE POLICY grades_access ON public.grades FOR SELECT TO authenticated USING (student_id = auth.uid() OR public.my_role() IN ('teacher','admin') OR EXISTS (SELECT 1 FROM public.parent_children pc WHERE pc.parent_id = auth.uid() AND pc.child_id = student_id));
CREATE POLICY announcements_read ON public.announcements FOR SELECT TO authenticated USING (true);
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
