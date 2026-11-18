# api·관리자·체험판 주소를 api 서버의 탄력적 IP로 연결하는 Cloudflare DNS 레코드
# 공급자는 CLOUDFLARE_API_TOKEN(이 영역의 DNS Write·Zone Read만 받은 토큰)을 쓴다

data "cloudflare_zone" "main" {
  filter = {
    name = local.domain
  }
}

# 프록시를 끄고 DNS로만 연결한다. 켜면 HTTPS가 Cloudflare에서 풀려 신청 내용과 관리자 화면의 명단이 그곳을 지나고,
# api가 요청 제한·접속기록에 쓰는 클라이언트 IP가 Cloudflare 주소가 된다. 처리방침 7번(국외 이전 없음)도 이 구성을 전제로 쓴다
resource "cloudflare_dns_record" "api_server" {
  for_each = toset([local.api_domain, local.admin_domain, local.demo_domain])

  zone_id = data.cloudflare_zone.main.id
  name    = each.value
  type    = "A"
  content = aws_eip.api_server.public_ip
  ttl     = 1 # 자동
  proxied = false
}
