"""Create secrets locally; never commit the generated file."""
import getpass,os,secrets
from pathlib import Path
p=Path(__file__).with_name(".env.free")
if p.exists():raise SystemExit("Já existe .env.free. Edite-o localmente; não vou substituir segredos.")
service=getpass.getpass("Credencial de acesso de serviço do próprio Site (não a senha da conta): ").strip()
if not service or any(c.isspace() for c in service):raise SystemExit("Credencial inválida.")
site=input("URL do Ágape Journey (Enter para usar o Site atual): ").strip() or "https://agapejourney.swoonyclove2048.chatgpt.site"
backend=input("Backend neural flag ou sentence (Enter = flag): ").strip() or "flag"
if backend not in {"flag","sentence"}:raise SystemExit("Backend inválido.")
v={"AGAPE_SITE_URL":site,"AGAPE_BRIDGE_TOKEN":secrets.token_urlsafe(48),"SITES_SERVICE_TOKEN":service,"LITELLM_MASTER_KEY":"sk-"+secrets.token_hex(32),"SPIRITUAL_SERVICE_TOKEN":secrets.token_urlsafe(40),"POSTGRES_PASSWORD":secrets.token_hex(24),"EMBEDDING_BACKEND":backend}
fd=os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
with os.fdopen(fd,"w",encoding="utf8") as f:
 for k,val in v.items():f.write(f"{k}={val}\n")
print("Arquivo .env.free criado no seu computador. Configure no ambiente secreto do Site apenas o AGAPE_BRIDGE_TOKEN (não publique ou compartilhe o arquivo).")
