# Sincronização obrigatória — Ágape Journey

**A publicação gerenciada é a fonte da verdade.** O repositório público contém em `web-release/` o espelho do código publicado, não um segundo servidor. A raiz histórica e o projeto Android permanecem separados. Nunca faça deploy direto da raiz ou do espelho para outro Cloudflare: isso pode quebrar os bindings do app existente.

## Regra de desenvolvimento

1. Antes de modificar, compare o Site em produção e o manifesto `site-sync.json` com o HEAD do GitHub. Se houver divergência, concilie-a antes de publicar outra alteração.
2. Implemente e teste no checkout oficial do Site. Preserve D1/R2, autenticação, contas, histórico, configurações, limites gratuitos e os segredos existentes. Alteração de banco exige revisão e plano separado.
3. Publique pelo fluxo nativo de Sites, confirme sucesso, URL e SHA da versão. Não invente status de teste, nem confunda uma versão salva com uma publicação.
4. No MESMO ciclo, exporte o commit exato autorizado em um diretório temporário:
   ```sh
   python release-control/export-site.py /caminho/checkout-site /tmp/agape-mirror-N --version N --commit SHA_COMPLETO --url https://agapejourney.swoonyclove2048.chatgpt.site
   ```
   Exporte somente objetos rastreados no commit; mantenha o manifest, o espelho e os payloads correspondentes juntos. Compare com o GitHub e publique uma branch/PR (ou commit fast-forward autorizado), sem apagar histórico, sem alterar Android e sem forçar push. O check local/CI deve passar.
5. Confirme o commit no GitHub e o check `node release-control/verify-sync.mjs`. Só considere a tarefa concluída quando **versão publicada e espelho GitHub** coincidirem; se a sincronização falhar, declare a pendência explicitamente.

## O que o espelho contém

- Código da interface, workers de voz, backend, autenticação, regras de geração de devocional, schema/migrações, testes, dependências e documentação versionados. Os workflows dentro de `web-release/.github/` são apenas fonte arquivada, não workflows ativos.
- Dados grandes não expostos pelo app são compactados, fatiados e acompanhados de SHA-256. Eles são reconstituídos de maneira reversível.
- Modelos de voz, WASM, imagens, áudio e corpora bíblicos públicos são referenciados pelo URL **já publicado**, tamanho e SHA-256 para evitar duplicar centenas de MB no GitHub. Licenças e atribuições são preservadas. O manifesto fixa a versão dos bytes, não uma URL imutável: se uma atualização remover ou alterar um asset, a reconstrução dessa versão antiga pode deixar de funcionar (o verificador falha explicitamente, nunca substitui silenciosamente).
- Configuração privada de hospedagem, segredos, dados de contas, relatos, exportações do banco, logs, chaves de assinatura e arquivos de ambiente reais ficam fora. `.env.example` é apenas um modelo sem segredos.

## Verificação e reconstrução

```sh
node release-control/verify-sync.mjs
# Opcional, acessa apenas os recursos públicos do site; requer ~160 MB:
node release-control/verify-sync.mjs --materialize /tmp/agape-source
```

O CI verifica os bytes do código e dos dados compactados e a estrutura dos URLs do manifesto; não baixa modelos a cada PR e não usa credenciais. A materialização verifica efetivamente os hashes dos assets externos. Configure um ambiente local próprio para executar o código. Nenhum desses passos acessa produção ou faz deploy, migração, seed ou reset de dados.

A automação de CI não pode obter por si só a credencial privada do Sites: a sincronização fica como etapa obrigatória do agente/mantenedor após cada publicação. Nenhum novo serviço pago, token ou acesso de escrita de produção é criado. Mudanças de backend e banco continuam exigindo revisão separada; sincronizar o código existente não executa essas mudanças.
