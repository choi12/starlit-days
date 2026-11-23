// 두 회원이 같은 체험 마을에 사는지(둘 다 실제 회원이어도 참) 보는 SQL 조건. 다른 회원을 가리키는 곳(건물 이웃 고르기,
// 핸들 찾기, 방 열쇠로 방 열기, 차단·신고 대상)이 같이 써서 체험 마을 회원과 실제 회원이 서로 만나지 않는다.
// a, b는 쿼리 빌더의 열(`member.id`)이나 매개변수(`:userId`)다. 칸·방명록 글·응원 번호는 이렇게 만난 회원에게서만 생긴다
export function sameVillage(a: string, b: string): string {
  return sameVillageAs(
    `(SELECT \`va\`.\`village_id\` FROM \`users\` \`va\` WHERE \`va\`.\`id\` = ${a})`,
    b,
  );
}

// 쿼리에 이미 붙인 users 행의 마을 칸(`user.villageId`)으로 같은 조건을 본다. 후보마다 하위 쿼리를 돌리지 않는다
export function sameVillageAs(village: string, b: string): string {
  return `${village} <=> (SELECT \`vb\`.\`village_id\` FROM \`users\` \`vb\` WHERE \`vb\`.\`id\` = ${b})`;
}
