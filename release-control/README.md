# Publicação segura do Ágape Journey

O aplicativo em produção permanece no mesmo Site gerenciado. O diretório `web-release/` contém apenas os arquivos de apresentação da versão publicada inicial (v22). A raiz histórica deste repositório **não é um espelho completo da produção**. Não faça deploy da raiz diretamente para Cloudflare: isso criaria outra hospedagem e não teria acesso ao banco existente.

1. Altere arquivos existentes da lista em `allowlist.json`, em uma branch do próprio repositório.
2. Abra um pull request para `main`. O workflow de validação verifica escopo, alterações potencialmente destrutivas e sintaxe JS. Não misture mudanças de infraestrutura, banco, dependências, CI ou Android nesse PR.
3. Somente um PR autorizado do mantenedor, aprovado e mesclado após o check verde, pode disparar o deploy gerenciado. O publicador precisa confirmar que cada arquivo de base corresponde ao conteúdo atual no Site, que o merge é o atual HEAD e que nenhuma alteração posterior se perderá. Se houver divergência, interromper e reconciliar a partir da versão de produção.
4. Build e testes sem acesso a dados reais; publicar uma nova versão no MESMO Site por meio das ferramentas nativas. Preservar bindings DB e BUCKET, configurações, segredos e acesso público. Não executar comandos remotos de migração, reset, limpeza, seed ou importação de banco. Conservar versão anterior para rollback do código (não restauração do banco).
5. Alterações de backend, dependências, autenticação, APIs, dados locais, corpus bíblico ou schema exigem revisão separada. Mudanças em banco exigem plano de migração compatível, backup validado e autorização específica. Verificação de sintaxe não é garantia de ausência de regressão.

O GitHub nunca recebe tokens do Sites, chaves de IA, logs de usuários, exportações do banco nem arquivos de assinatura. O build Android é separado.
