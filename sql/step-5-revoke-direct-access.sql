-- Supabase SQL Editor에서 표시된 순서대로 실행하세요.
-- 이 파일은 제안이며 아직 실행되지 않았습니다.

-- 1) 적용 전 권한 기록
SELECT grantee, privilege_type, is_grantable
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND table_name = 'learning_notes'
  AND grantee IN ('PUBLIC', 'anon', 'authenticated')
ORDER BY grantee, privilege_type;

SELECT role_name,
       has_table_privilege(role_name, 'public.learning_notes', 'SELECT') AS can_select,
       has_table_privilege(role_name, 'public.learning_notes', 'INSERT') AS can_insert,
       has_table_privilege(role_name, 'public.learning_notes', 'UPDATE') AS can_update,
       has_table_privilege(role_name, 'public.learning_notes', 'DELETE') AS can_delete
FROM (VALUES ('anon'), ('authenticated')) AS roles(role_name)
ORDER BY role_name;

-- 2) 이 테이블에 대한 직접 권한만 회수합니다.
REVOKE ALL ON TABLE public.learning_notes FROM PUBLIC, anon, authenticated;

-- 3) 위의 두 확인 SELECT를 다시 실행해 적용 후 권한을 확인하세요.
