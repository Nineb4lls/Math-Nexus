# Integração Math Nexus — etapa 1 (cliente)

> Contrato preliminar. A implementação atual do servidor e o fluxo de entrada com PKCE estão em [integracao-servidor.md](integracao-servidor.md). Esse documento substitui as instruções de entrada por código na URL descritas abaixo.

Implementado somente no Math Nexus. O repositório e o Firebase do Nexus não foram modificados. Este documento é um contrato proposto para o backend do passo 2, não uma API já publicada.

## Ativação

`dist/nexus-config.js` mantém `integrated: false` até o backend estar disponível. Acesso normal continua em demonstração. Entrada `/#nexus_code=CODIGO` força o modo integrado mesmo com a configuração desligada. O código é retirado imediatamente do endereço e substituído por `#nexus=1`, que mantém o modo integrado ao atualizar a página. Falha de autenticação bloqueia o jogo integrado, sem assumir o progresso local como progresso do aluno.

Depois do backend e da validação ponta a ponta, configurar `integrated: true` para exigir sessão em todo acesso. O portal oficial é https://www.nexuscnd.com.br/. Não publicar chaves privadas, senhas ou credenciais administrativas no JavaScript.

## API de mesma origem proposta

Todas as rotas abaixo ficam sob `/api/math`, no servidor do Math. Respostas JSON, `Cache-Control: no-store`. O servidor acessa o Firebase `portalcnd` e mantém os dados de Math em área própria. Não permitir que o navegador grave notas, permissões ou gabaritos diretamente.

| Método e rota | Entrada | Saída |
|---|---|---|
| POST `/session/exchange` | `{code}` | `{student:{uid},csrfToken}` + cookie de sessão |
| GET `/session` | Cookie | Mesmo objeto de sessão |
| GET `/journey` | Cookie | Jornada abaixo |
| POST `/attempts` | `{planetId,retry,previousAttemptId}` | Jornada atualizada |
| POST `/answers` | `{planetId,attemptId,questionId,choiceId,activeMs,requestId}` | Jornada atualizada |

O código deve ter validade curta, uso único e vínculo à conta autenticada pelo Nexus. O servidor precisa validar o token Firebase do portal, não confiar em UID recebido do navegador. Cookie de sessão HttpOnly, Secure e SameSite; validar Origin e `X-Math-CSRF` nas mutações autenticadas. O fluxo de emissão do código no Nexus e a validação no servidor ainda precisam ser implementados e revisados no passo 2. Código em fragmento evita enviá-lo ao servidor/CDN no carregamento inicial da página.

401 exige nova entrada pelo Nexus. Falhas de rede mantêm a resposta pendente, sem revelar correção ou liberar outra resposta; Confirmar resposta reenvia o mesmo conteúdo. O servidor deve responder de forma idempotente, inclusive a uma requisição cujo primeiro resultado se perdeu.

## Jornada

```json
{
  "planets": {
    "soma": {
      "completed": false,
      "attempt": {
        "id": "attempt-id",
        "number": 1,
        "title": "Números até 9 999",
        "questions": [
          {
            "id": "question-id",
            "version": "v1",
            "position": 1,
            "difficulty": "easy",
            "story": "Contexto da questão",
            "prompt": "Enunciado?",
            "choices": [{"id":"a","text":"10"},{"id":"b","text":"20"}]
          }
        ],
        "responses": [],
        "result": null
      }
    }
  }
}
```

O exemplo abrevia a lista: cada tentativa exige exatamente 15 questões, posições 1–15, easy em 1–5, medium em 6–10, hard em 11–15. Incluir entrada para todos os planetas da etapa (`soma`, `subtracao`, `multiplicacao`, `divisao`, `nucleo`); usar `attempt: null` antes da primeira tentativa. Não enviar gabaritos junto às questões. O cliente inicial renderiza enunciado e alternativas; ilustrações do banco remoto ainda precisam de um contrato próprio e não reutilizam desenhos de questões locais diferentes.

`responses` é um prefixo ordenado das questões respondidas: `{questionId,choiceId,correct,explanation?}`. Só enviar explicação quando correta. Ao concluir, `result: {correct:11,passed:true}`. `completed` é o estado de conquista confirmado pelo servidor. A API deve garantir consistência entre resultado e conquista.

O backend sorteia e persiste 1 de 10 variantes por posição, total de 150 questões por planeta. Reabrir ou atualizar retoma a mesma tentativa. `retry:false` cria ou retoma sem apagar resultados. `retry:true` só é aceito após reprovação e usa `previousAttemptId` para impedir duas novas tentativas por reenvio. A seleção deve mudar em relação à tentativa anterior em cada posição. Não foram criadas 150 questões nesta etapa.

Uma resposta por posição, na ordem; correção, regra de 11/15, desbloqueios e vínculo aluno/turma são responsabilidade do servidor. `requestId` é estável por tentativa/questão; nunca representa autorização. Verificar o dono da tentativa pela sessão e rejeitar alteração de resposta já registrada. Guardar os resultados anteriores para os relatórios do Nexus.

## Tempo ativo e limites

O cliente soma tempo com a questão aberta, sem resposta e com a aba visível e a janela em foco. Para ao responder, sair do desafio ou ocultar a aba. Não aplica penalidade automática por troca de aba. Tempo é uma observação do cliente, não prova de dificuldade nem dado confiável para decisões de segurança.

Nesta etapa, o tempo de uma questão ainda não respondida vive em memória; um recarregamento perde esse intervalo. Para relatórios com recuperação após fechamento, implementar checkpoints de tempo no servidor no passo 2. Nenhum progresso acadêmico integrado é gravado no localStorage. O progresso de demonstração continua separado. Credenciais administrativas, regras Firebase e relatórios no Nexus não fazem parte desta etapa.

## Verificação antes de ativar em produção

Executar testes automatizados e testar com dois alunos reais de teste: isolamento entre contas, entrada por código, expiração, recarga, resposta reenviada, duas abas, retomada, 10/15 reprovando e 11/15 aprovando. Confirmar que respostas do servidor nunca incluem gabaritos das questões não respondidas. A integração real permanece indisponível até o passo 2 e a inclusão do cartão no Nexus.
