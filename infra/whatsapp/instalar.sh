#!/usr/bin/env bash
# Instala o servidor de WhatsApp da plataforma (Evolution API 2.3.7 + Postgres + Redis + HTTPS automático).
# Uso, na VPS Ubuntu:             sudo bash instalar.sh            (endereço automático via sslip.io)
#                                  sudo bash instalar.sh meu.dominio (se você tiver um domínio apontado para a VPS)
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "Rode com sudo: sudo bash instalar.sh"; exit 1; }

VERSAO_EVOLUTION="v2.3.7"   # 2.4+ exige licença da Evolution Foundation: não atualizar sem testar
PASTA=/opt/evolution

echo ">> Atualizando o sistema e instalando o Docker..."
apt-get update -y
apt-get install -y ca-certificates curl ufw openssl
command -v docker >/dev/null || curl -fsSL https://get.docker.com | sh

IP=$(curl -fsS https://api.ipify.org)
DOMINIO="${1:-whatsapp.${IP//./-}.sslip.io}"

mkdir -p "$PASTA" && cd "$PASTA"

# Gera senhas só na primeira instalação (reinstalar mantém as mesmas)
if [ ! -f .env ]; then
  cat > .env <<EOF
DOMINIO=${DOMINIO}
EVOLUTION_API_KEY=$(openssl rand -hex 24)
POSTGRES_PASSWORD=$(openssl rand -hex 16)
WHATSAPP_WEBHOOK_TOKEN=$(openssl rand -hex 24)
EOF
fi
set -a; . ./.env; set +a

cat > docker-compose.yml <<'EOF'
services:
  evolution:
    image: evoapicloud/evolution-api:${VERSAO_EVOLUTION}
    restart: always
    depends_on: [postgres, redis]
    environment:
      SERVER_URL: https://${DOMINIO}
      AUTHENTICATION_API_KEY: ${EVOLUTION_API_KEY}
      AUTHENTICATION_EXPOSE_IN_FETCH_INSTANCES: "false"
      DEL_INSTANCE: "false"
      DATABASE_ENABLED: "true"
      DATABASE_PROVIDER: postgresql
      DATABASE_CONNECTION_URI: postgresql://evolution:${POSTGRES_PASSWORD}@postgres:5432/evolution?schema=public
      DATABASE_CONNECTION_CLIENT_NAME: controlaweb
      # Precisa guardar as mensagens: é com a enquete original que os votos são decifrados
      DATABASE_SAVE_DATA_INSTANCE: "true"
      DATABASE_SAVE_DATA_NEW_MESSAGE: "true"
      DATABASE_SAVE_MESSAGE_UPDATE: "true"
      DATABASE_SAVE_DATA_CONTACTS: "true"
      DATABASE_SAVE_DATA_CHATS: "true"
      CACHE_REDIS_ENABLED: "true"
      CACHE_REDIS_URI: redis://redis:6379/6
      CACHE_REDIS_PREFIX_KEY: evolution
      CACHE_LOCAL_ENABLED: "false"
      LOG_LEVEL: ERROR,WARN
      QRCODE_LIMIT: "30"
    volumes:
      - evolution_instances:/evolution/instances

  postgres:
    image: postgres:16-alpine
    restart: always
    environment:
      POSTGRES_USER: evolution
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: evolution
    volumes:
      - postgres_data:/var/lib/postgresql/data

  redis:
    image: redis:7-alpine
    restart: always
    command: redis-server --appendonly yes
    volumes:
      - redis_data:/data

  caddy:
    image: caddy:2-alpine
    restart: always
    ports: ["80:80", "443:443"]
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy_data:/data
    depends_on: [evolution]

volumes:
  evolution_instances:
  postgres_data:
  redis_data:
  caddy_data:
EOF

cat > Caddyfile <<EOF
${DOMINIO} {
  reverse_proxy evolution:8080
}
EOF

echo "VERSAO_EVOLUTION=${VERSAO_EVOLUTION}" >> .env
sort -u -t= -k1,1 .env -o .env

# Imagens Ubuntu da Oracle Cloud vêm com regras próprias de iptables que bloqueiam tudo além do SSH
if [ -f /etc/iptables/rules.v4 ] && grep -q "icmp-host-prohibited" /etc/iptables/rules.v4; then
  echo ">> Oracle Cloud detectada: liberando as portas 80 e 443 no iptables..."
  for porta in 80 443; do
    iptables -C INPUT -p tcp --dport $porta -j ACCEPT 2>/dev/null || iptables -I INPUT 5 -p tcp --dport $porta -j ACCEPT
  done
  command -v netfilter-persistent >/dev/null && netfilter-persistent save >/dev/null
  echo ">> Liberando só SSH, HTTP e HTTPS..."
else
echo ">> Liberando só SSH, HTTP e HTTPS no firewall..."
ufw allow OpenSSH >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null
ufw --force enable >/dev/null
fi

echo ">> Subindo os serviços (a primeira vez demora alguns minutos)..."
docker compose pull
docker compose up -d

echo ">> Aguardando o HTTPS ficar pronto..."
for i in $(seq 1 40); do
  if curl -fsS "https://${DOMINIO}" >/dev/null 2>&1; then break; fi
  sleep 5
done

cat <<EOF

==========================================================
 Servidor de WhatsApp pronto!

 Cadastre na Vercel (Settings > Environment Variables):

 EVOLUTION_URL=https://${DOMINIO}
 EVOLUTION_API_KEY=${EVOLUTION_API_KEY}
 WHATSAPP_WEBHOOK_TOKEN=${WHATSAPP_WEBHOOK_TOKEN}

 Depois faça o Redeploy na Vercel.
 Para ver de novo a chave: cat ${PASTA}/.env
==========================================================
EOF
