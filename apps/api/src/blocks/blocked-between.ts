// 두 회원 사이에 어느 방향이든 차단이 있는지 보는 SQL 조건. 건물·이웃 방·방명록·소식이 같이 쓴다
// a, b는 쿼리 빌더의 열(`visit.visitorId`)이나 매개변수(`:userId`)다. 효과는 지우지 않고 읽을 때 걸러서 풀면 기록이 다시 보인다
export function blockedBetween(a: string, b: string): string {
  return (
    'EXISTS (SELECT 1 FROM `user_blocks` `block` WHERE ' +
    `(\`block\`.\`blocker_id\` = ${a} AND \`block\`.\`blocked_id\` = ${b}) OR ` +
    `(\`block\`.\`blocker_id\` = ${b} AND \`block\`.\`blocked_id\` = ${a}))`
  );
}
