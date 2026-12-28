# Ágape Journey Android

Aplicativo Android (Java / Android WebView), API 36, min SDK 26. Usa a mesma aplicação publicada e a mesma conta de usuário, sem duplicar o banco. A navegação principal é restrita ao domínio HTTPS oficial, e links HTTPS externos abrem no navegador. Não há ponte nativa JS, nem acesso a arquivos locais ou permissões além de Internet. Há tela nativa de erro/reconexão.

## Build gratuito
Execute o workflow **Ágape — Android APK e App Bundle** na branch main em Actions.
- APK de teste: applicationId `com.agapejourney.app.test`.
- AAB de lançamento: applicationId `com.agapejourney.app` (identificador proposto; confirme disponibilidade antes do primeiro envio).
- Sem chave de upload, o AAB é *não assinado* e não pode ser enviado ao Google Play. O APK de teste já é assinado para instalação local. Não confunda os arquivos.

Para assinar o AAB, configure os secrets `AGAPE_ANDROID_KEYSTORE_B64`, `AGAPE_ANDROID_KEYSTORE_PASSWORD`, `AGAPE_ANDROID_KEY_ALIAS`, `AGAPE_ANDROID_KEY_PASSWORD`. Preserve uma cópia segura e privada da chave de upload fora do GitHub, nunca comite a chave ou senhas. O workflow assina e verifica o bundle apenas na main. As versões sucessivas usam versionCode crescente. Os artefatos ficam disponíveis por três dias; reexecute quando necessário.

O Play Console exige cadastro e taxa única de publicação de US$25, além de requisitos de teste, privacidade, Data Safety e exclusão de contas. Nenhum pagamento foi contratado. O AAB precisa de teste em dispositivos reais e aprovação da loja. Alterações na aplicação web chegam à versão Android na próxima abertura online; alterações do wrapper exigem novo AAB.
