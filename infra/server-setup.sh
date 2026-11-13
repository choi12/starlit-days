#!/bin/sh
# EC2에 Docker와 AWS 명령 도구를 설치하고 스왑 파일을 둔다. State Manager가 서버가 처음 등록될 때 root로 돌리고, 여러 번 돌려도 된다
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

# 메모리 1GiB 서버라 배포 때 잠깐 늘어나는 메모리를 받을 스왑 파일을 둔다.
# 크기는 AWS 안내(RAM 2GB 이하는 RAM의 2배, https://repost.aws/knowledge-center/ec2-memory-partition-hard-drive)를 따른다
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
fi
swapon --show=NAME --noheadings | grep -qx /swapfile || swapon /swapfile
grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
