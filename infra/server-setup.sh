#!/bin/sh
# EC2에 Docker와 AWS 명령 도구를 설치한다. State Manager가 서버가 처음 등록될 때 root로 돌리고, 여러 번 돌려도 된다
set -eu
export DEBIAN_FRONTEND=noninteractive

# Docker 공식 apt 저장소 (https://docs.docker.com/engine/install/ubuntu/)
# 자동 업데이트가 dpkg를 잡고 있으면 설치가 실패하지 않고 기다리게 한다(DPkg::Lock::Timeout)
apt-get update
apt-get install -y -o DPkg::Lock::Timeout=300 ca-certificates curl
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
cat > /etc/apt/sources.list.d/docker.sources << EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}")
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF
apt-get update
apt-get install -y -o DPkg::Lock::Timeout=300 docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

# AWS 공식 snap 패키지. 배포 때 ECR 로그인과 Parameter Store 읽기에 쓴다
snap install aws-cli --classic
