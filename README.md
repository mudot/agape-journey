# Ágape Journey

Aplicativo web responsivo, em português brasileiro, para leitura e estudo cristão. O projeto usa Vinext e Cloudflare no Sites.

## Experiência
- Geração temática instantânea com 34 temas e combinação de palavras-chave; fallback identificado para temas livres.
- Versículo base, reflexão, passagem bíblica, contexto, sugestões de vídeos e fontes.
- Leitura com fonte ajustável, tema grafite/claro, sumário, ícones de traço e menu inferior fixo em dispositivos móveis.
- Favoritos e anotações persistentes por tema, armazenados no navegador do dispositivo.
- 30 vídeos reais pesquisados, filtrados por tema, miniaturas e player oficial na própria tela; link externo alternativo.

## Texto bíblico
26 capítulos da Almeida Revista e Corrigida (Lisboa, 1911) incluídos localmente, com grafia histórica, sem notas editoriais; as 50 referências do catálogo funcionam sem rede. A edição é de domínio público. Ver `BIBLE-SOURCES.json` para a proveniência de cada capítulo, Project Gutenberg 62383 e estruturação CC0 do repositório mazza/biblia-arc1911. A Bible API fornece fallback para referências não incluídas; sua disponibilidade externa não é garantida.

## Integrações opcionais
Configure segredos no ambiente de servidor, nunca no navegador ou repositório:
- `YOUTUBE_API_KEY`: habilita pesquisa ao vivo pela API oficial YouTube Data v3, com filtro de vídeos incorporáveis. Sem a chave, opera com catálogo local.
- `OPENAI_API_KEY`: habilita geração dinâmica de reflexões via Responses API, com seleção de referências bíblicas do catálogo e validação estrutural. Sem chave ou em caso de erro, gera reflexão local.
- `OPENAI_MODEL`: opcional; padrão gpt-6-luna (modo rápido).

A chave da OpenAI foi configurada no Sites; a geração ao vivo foi confirmada em produção em 26/12/2026. O catálogo local segue disponível quando a API falha. O código das versões 3 e 4 foi sincronizado no repositório privado mudot/agape-journey. Uma automação do Sites verifica versões publicadas a cada hora e sincroniza sem force push; a primeira execução agendada ainda não foi observada. Instagram e Dailymotion não estão integrados.

## Desenvolvimento
- Instale dependências com o gerenciador configurado; execute `npm run dev` e `npm run build`.
- HTML em `app/sela.html`, recursos em `public/`, endpoints em `app/api/`.
- Confirme o repositório GitHub de destino antes de sincronizar.
- O progresso comprovado está em `CHECKLIST.md`.


## Contas e Jornada 365
A autenticação interna usa cadastro e login por e-mail e senha, com hash scrypt (N=32768, r=8, p=3), salt aleatório e sessões opacas revogáveis com cookies HttpOnly, Secure e SameSite. O acesso externo ao Site continua privado e protegido pelo mecanismo nativo do Sites. O D1 armazena perfil, biblioteca, anotações e progresso isolados por identificador autenticado. A biblioteca local pode ser importada mediante ação explícita. Visitantes sem login têm acesso ao catálogo e à jornada local; a IA requer login e tem limite inicial de 20 tentativas por conta/dia UTC. A jornada contém 365 tópicos e gera/cacheia cada leitura sob demanda, sem disparar 365 requisições em massa.
Uma conta criada com o mesmo e-mail da identidade nativa autenticada reaproveita o identificador dos dados anteriores. As chaves locais históricas são mantidas para preservar os dados do dispositivo. Confirmação de e-mail e recuperação de senha ainda não foram configuradas: não abrir cadastro público até integrá-las, validar abuso e persistência entre dispositivos. Ver LAUNCH.md.

Teste de regressão local (SQLite em memória): `node scripts/test-account.mjs` e `node scripts/test-auth.mjs` (scrypt real, sessões, expiração e limitação de tentativas). Após o build, execute `node scripts/test-worker-auth.mjs` para testar o Worker compilado e um D1 efêmero, com cadastro, login, logout, biblioteca e jornada persistidos. Não substituem teste entre dispositivos em produção.

## Experiência ampliada
- Perfil e leitor em Configurações: quatro fontes, tamanho, espaçamento, superfície, largura; avatar JPEG reduzido no navegador e armazenado em R2 privado. Alteração de e-mail/senha requer senha atual e revoga as outras sessões. A confirmação do e-mail e recuperação de senha continuam pendentes para lançamento público.
- Histórico dos devocionais gerados a partir da v7: lista e calendário, separados dos favoritos. O histórico de visitante fica no navegador (até 400 itens); o histórico autenticado é persistido em D1. Não é possível reconstruir leituras antigas que não foram armazenadas.
- Marca-texto e sublinhado por seleção do texto; marcações isoladas por usuário e leitura. Compartilhamento por link revogável e imagem PNG vertical; integração com a folha de compartilhamento do dispositivo quando disponível, download manual como alternativa. Não publica diretamente no Instagram.
- Grupos com convite renovável, compartilhamento de leituras e progresso individual/agregado; acesso validado em todas as operações no servidor. O Site segue privado, de modo que links e convites não concedem acesso externo à hospedagem.
- Sugestão sazonal calculada pelo calendário cristão ocidental com datas fixas e móveis. Tendências consultadas no feed RSS do Google Trends Brasil e convertidas em temas amplos de reflexão, sem enviar informações do usuário ao provedor; fallback editorial explicitamente identificado.
- Teste de regressão do Worker: `node scripts/test-experience.mjs` depois do build.

## Motor contextual
Leia `integrations/README.md`. O motor agora interpreta até 4.000 caracteres, compõe usando a base Almeida 1911 real e valida referências e repetições antes de entregar. Relatos livres não caem no catálogo; Gemini é o provedor preferido para temas públicos após configuração, e apenas para dados pessoais em modo pago explicitamente aprovado. Até então, usa a OpenAI já configurada ou gateway privado quando disponível. Integrações opcionais e fontes de referência ficam separadas em `integrations/`; sem implantação desses serviços o worker usa corpus e histórico existentes.
