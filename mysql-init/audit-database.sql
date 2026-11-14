-- 로컬·CI MySQL에 관리자 접속기록을 두는 데이터베이스를 만든다. 운영 RDS는 infra/scripts/create-db-users.sh가 만든다
CREATE DATABASE IF NOT EXISTS starlit_audit;
-- 로컬 계정은 마이그레이션과 테스트 정리까지 하므로 모든 권한을 준다. 운영 api 계정은 SELECT·INSERT만 받는다
GRANT ALL ON starlit_audit.* TO 'starlit'@'%';
