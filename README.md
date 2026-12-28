# Ágape Journey

Aplicativo cristão de leitura bíblica, jornada de devocionais e reflexões personalizadas, em português brasileiro.

**Aplicativo público:** https://agapejourney.swoonyclove2048.chatgpt.site

## Projeto e distribuição

- A versão publicada é hospedada em Sites / Cloudflare, com dados persistentes em bindings D1 e R2, sem servidor pessoal ligado.
- Geração contextual e recuperação semântica usam a infraestrutura gratuita configurada com limites estritos; quando a cota termina a geração pode ficar indisponível. Os segredos ficam exclusivamente na hospedagem e nos secrets necessários ao CI.
- A raiz do repositório contém versões históricas. `web-release/` espelha o código publicado da v29, inclusive backend e voz; arquivos públicos grandes são registrados por SHA-256 no [manifesto de sincronização](release-control/site-sync.json). Veja [sincronização obrigatória](release-control/README.md) e [regras de desenvolvimento](AGENTS.md). O GitHub não é outro ambiente de produção.
- [Android](android/README.md): geração de APK de teste e AAB usando Actions; o envio ao Google Play requer assinatura, testes, política de privacidade e conta Play Console. A loja cobra taxa única de cadastro; não há contratação automática.
- [Checklist](CHECKLIST.md) e [plano de lançamento histórico](LAUNCH.md).

## Contribuições e privacidade

Proponha melhorias via pull requests. Não inclua chaves, credenciais, relatos pessoais, registros privados de usuários ou exportações de banco de dados. Use fixtures fictícias nos testes. O repositório é público mas a abertura do código não constitui, por si só, uma licença de redistribuição de todo o conteúdo. Respeite as licenças das bibliotecas e traduções (veja BIBLE-SOURCES.json e atribuições associadas).

O aplicativo é uma beta pública. Recuperação de conta, confirmação de e-mail, política de privacidade e exclusão de conta precisam passar por revisão antes de distribuição na loja.
