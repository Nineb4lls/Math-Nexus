# Servidor Math Nexus

Este documento substitui o contrato preliminar de entrada de integracao-nexus.md. O repositório Nexus não foi alterado. Em 11/12/2026, após autorização explícita, foram criados a conta de serviço, o papel personalizado e a federação restrita à produção. As regras math_nexus foram acrescentadas e conferidas após recarregar o Firebase, preservando semanticamente todas as regras anteriores. As quatro variáveis GCP foram salvas somente em produção na Vercel.

## Entrada em nova aba

O mantenedor do Nexus pode usar `nexus-launch-example.js` no clique do cartão Math. O exemplo não é carregado pelo jogo e não foi aplicado ao Nexus.

O cartão abre `https://math-nexus-ten.vercel.app/#nexus=1&connect=1`. A aba Math gera um verificador aleatório e envia somente seu hash ao portal via postMessage. Origem, janela e identificador de solicitação são conferidos. O portal envia token Firebase e hash para `/api/math/launch`. O servidor verifica assinatura, projeto, revogação e perfil de aluno, e emite um código de 60 segundos. O Math recebe o código e o troca junto com o verificador por sessão. Isso impede que um código obtido por outra aba seja suficiente para entrar.

Código é consumido por transação. Cookie de sessão: Secure, HttpOnly, SameSite=Strict, oito horas. POSTs autenticados exigem CSRF e origem canônica. CORS somente em `/launch`, para `https://www.nexuscnd.com.br`. Links antigos com nexus_code na URL são rejeitados. Tokens não vão para URL ou localStorage.

## Rotas

Prefixo `/api/math`, JSON, no-store. Adicionadas ao contrato anterior:

- POST `/launch`: Bearer Firebase e `{challenge}` -> `{code}`.
- POST `/session/exchange`: agora exige `{code,verifier}` -> sessão.
- POST `/logout`: invalida apenas a sessão; exige CSRF.

As rotas session, journey, attempts e answers mantêm o contrato anterior. UID vem da sessão; o cliente não define nota, aprovação, turma ou aluno. O servidor consulta somente role, classId e turmaId do perfil e não lê senhas. Contas desativadas ou revogadas perdem acesso. O lançamento é limitado a 20 solicitações por minuto por conta autenticada.

## Persistência e banco

Banco em `math_nexus/banks/{planetId}`: `{published:true,version,title,questions:[...]}`. Cada questão tem id, version, position, difficulty, prompt, choices [{id,text}], answerId e, opcionalmente, story, explanation e skill. Exige 150 questões: dez por posição 1–15, dificuldades easy/medium/hard em grupos de cinco. Nenhum banco real foi gerado ou inserido nesta etapa; banco incompleto é recusado.

`math_nexus/students/{uid}` guarda turma, conquistas, tentativa atual e todas as anteriores. Cada tentativa preserva uma cópia versionada das questões. Reabrir retoma; refazer após reprovação muda todas as variantes. Transações por aluno impedem sobrescrita concorrente. Uma resposta por posição, na ordem; reenvio idêntico é idempotente. 11/15 aprova. O cliente recebe somente a tentativa atual, sem gabaritos, e explicação apenas após acerto.

Credenciais Google renovam automaticamente. Expiração de credenciais ou sessão e logout não apagam registros acadêmicos. Os testes de permanência usam armazenamento simulado; persistência real aguarda implantação. security/launchCodes, security/sessions e security/launchLimits guardam apenas controle de acesso; registros expirados ainda não têm limpeza automática.

Limites atuais: relatórios do professor ainda não implementados; ilustrações do banco remoto precisam de contrato próprio; tempo ativo não enviado ainda se perde no recarregamento. Tempo não é interpretado como dificuldade nem aplica penalidade por troca de aba.

## Configuração revisável

Valores exatos em `config/math-access-plan.json`. Criar identidade math-nexus-server, sem chave privada, e federação restrita à equipe Nick, projeto math-nexus, somente produção. As quatro variáveis GCP do plano são identificadores públicos, não segredos. Preview não recebe acesso ao Firebase de produção.

Custom role: firebaseauth.users.get, firebasedatabase.instances.get e firebasedatabase.instances.update. O servidor usa Firebase Admin SDK com databaseAuthVariableOverride e operações limitadas aos caminhos Math; perfil Nexus é somente consultado.

**Limitação importante:** a permissão IAM firebasedatabase.instances.update permite ler e gravar a instância inteira, além de modificar regras. O override é uma restrição da aplicação, não impede que código comprometido use essa identidade com privilégios amplos. Não apresentar essa permissão como limitada à pasta Math. Obter aprovação explícita da abrangência antes de conceder.

`config/math-rules-addition.json` é um acréscimo DENTRO de rules, nunca uma substituição do conjunto existente. Nenhum aluno recebe leitura/gravação direta em Math. Banks é somente leitura para o serviço; students/security permitem escrita do serviço. Importação de questões por administrador é uma etapa separada.

## Implantação pendente

Servidor publicado em produção em 11/12/2026, commit `b13b52631f729f1a3f2e0be9c712896746488459`. A verificação `node tests/live-connection.cjs` confirmou: sessão ausente retorna 401; consulta real ao Firebase de uma sessão aleatória inexistente retorna 401 (credenciais federadas e leitura do banco funcionaram); preflight do Nexus retorna 204; origem externa retorna 403. Nenhuma conta ou dado de aluno foi usado. Gravação acadêmica, login completo e revogação com contas reais ainda não foram validados em produção.

Firebase Admin foi fixado em 13.6.0 por incompatibilidade CommonJS/ESM de sua versão 14.6.0 com o runtime da Vercel. UUID transitivo foi fixado em 11.1.1. Após o ajuste: 43 testes passaram, importação do SDK passou e npm audit não apontou vulnerabilidades.

1. Concluído: autorização explícita da abrangência de acesso.
2. Concluído: identidade, custom role e federação conforme plano, sem chave privada. O assistente do Google Cloud ativou as APIs necessárias.
3. Concluído: regras do Math publicadas preservando as atuais; variáveis GCP somente em produção no projeto Vercel.
4. Publicação e leitura real concluídas. Pendente: validar login completo, renovação, gravação/persistência e duas contas de teste. A demonstração permanece funcionando com integrated:false.
5. Responsável pelo Nexus aplica cartão e conexão; preparar bancos completos e só então ativar para alunos.

Verificação local: `npm test`. Os testes não usam contas nem dados reais de alunos.

Referências: https://vercel.com/docs/oidc/gcp ; https://firebase.google.com/docs/projects/iam/permissions ; https://firebase.google.com/docs/database/admin/start ; https://firebase.google.com/docs/auth/admin/verify-id-tokens .
