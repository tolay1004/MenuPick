# 배포 방법

## A. 사내·개인 PC에서 상시 실행 (Windows)

1. Node.js 22.13 이상 설치 (`winget install OpenJS.NodeJS.LTS`)
2. 프로젝트 폴더에서 1회 실행해 DB 생성 및 초기 관리자 비밀번호 확인
   ```powershell
   cd C:\Antigravity\Homepage
   $env:ADMIN_PASSWORD = "8자이상-강력한-비밀번호"
   npm start
   ```
3. 상시 실행: 작업 스케줄러에 "사용자 로그온 시" 또는 "시스템 시작 시" 작업으로 등록
   - 프로그램: `C:\Program Files\nodejs\node.exe`
   - 인수: `server/index.js`
   - 시작 위치: `C:\Antigravity\Homepage`
   - 환경 변수 `HOST=127.0.0.1` 을 함께 설정하면 같은 PC에서만 접속 가능

## B. Linux 서버 (systemd + Nginx + HTTPS)

```bash
# 1) Node.js 22 설치 후 배포
sudo mkdir -p /opt/menupickai && sudo cp -r ./ /opt/menupickai/   # data/ 는 제외해도 됨
cd /opt/menupickai

# 2) 서비스 파일 /etc/systemd/system/menupickai.service
[Unit]
Description=menupickai
After=network.target

[Service]
WorkingDirectory=/opt/menupickai
ExecStart=/usr/bin/node server/index.js
Environment=PORT=3000
Environment=HOST=127.0.0.1
Environment=SECURE_COOKIE=1
Environment=DATA_DIR=/var/lib/menupickai
Environment=SESSION_HOURS=8
# 최초 1회만 필요 (이후 제거)
Environment=ADMIN_PASSWORD=강력한-비밀번호
Restart=on-failure
User=menupickai

[Install]
WantedBy=multi-user.target
```

```bash
sudo useradd -r -s /usr/sbin/nologin menupickai
sudo mkdir -p /var/lib/menupickai && sudo chown -R menupickai /var/lib/menupickai /opt/menupickai
sudo systemctl daemon-reload && sudo systemctl enable --now menupickai
```

Nginx 리버스 프록시 (HTTPS 는 Let's Encrypt `certbot` 권장):

```nginx
server {
    listen 443 ssl http2;
    server_name example.com;
    # ssl_certificate ...; ssl_certificate_key ...;

    client_max_body_size 8m;   # 이미지 업로드 (3MB 원본 + base64 여유)

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-Proto https;
    }
}
server { listen 80; server_name example.com; return 301 https://$host$request_uri; }
```

> 리버스 프록시를 거치면 서버가 보는 IP가 프록시 IP가 됩니다. 로그인 잠금은 IP+아이디 기준이므로, 여러 사용자가 같은 프록시를 쓰면 잠금이 넓게 걸릴 수 있습니다. 필요하면 `server/routes.js` 의 `clientIp()` 를 `X-Forwarded-For` 처리로 바꾸세요 (신뢰할 수 있는 프록시에서만).

## C. Docker (선택)

`Dockerfile` 예시 (프로젝트 루트에 생성):

```dockerfile
FROM node:22-alpine
WORKDIR /app
COPY . .
ENV PORT=3000 HOST=0.0.0.0 DATA_DIR=/app/data SECURE_COOKIE=1
EXPOSE 3000
VOLUME ["/app/data"]
CMD ["node", "server/index.js"]
```

```bash
docker build -t menupickai .
docker run -d -p 3000:3000 -e ADMIN_PASSWORD=강력한-비밀번호 -v $(pwd)/data:/app/data --name menupickai menupickai
```

## D. 배포 후 점검 체크리스트
- [ ] `ADMIN_PASSWORD` 로 설정한 초기 비밀번호를 로그인 후 변경했다
- [ ] HTTPS 로 접속되고 `SECURE_COOKIE=1` 이 설정되어 있다
- [ ] `/admin/` 은 사내 IP 로만 열 수 있도록 Nginx 에서 `allow/deny` 를 설정했다 (권장)
- [ ] `data/` 폴더가 백업 대상에 포함되어 있다
- [ ] 관리자 화면에서 백업을 1회 생성해 다운로드가 되는지 확인했다
- [ ] 편집자 계정을 만들고 검수 요청 → 승인 흐름을 테스트했다

## E. 업데이트 절차
1. 관리자 화면 [백업·복구] → 백업 생성 및 다운로드
2. 서버 중지 → 소스 교체 (`data/` 는 유지)
3. `npm start` (또는 서비스 재시작) → DB 스키마는 자동 보정됩니다
4. 변경 사항은 [VERSIONING.md](VERSIONING.md) 를 확인하세요
