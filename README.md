# Math Nexus

Jogo educativo de matemática com exploração espacial, planetas, desafios e uma oficina de naves. O projeto usa HTML, CSS e JavaScript, sem etapa de compilação ou dependências de execução.

## Estrutura

- `dist/`: site completo, incluindo imagens, fontes, sons e código.
- `docs/planeta-1-questoes.md`: documentação das questões do primeiro planeta.
- `vercel.json`: configuração para servir a pasta `dist` na Vercel.
- `.openai/hosting.json`: identificação da publicação original no ChatGPT Sites.

## Feedback das respostas

Ao responder, o estudante vê uma animação de acerto ou erro diretamente sobre a tela, com pulso, som correspondente e desfoque do conteúdo ao fundo. A animação não exige fechar uma janela. O controle de som do jogo também controla esses efeitos.

Cada questão aceita uma resposta. As alternativas ficam bloqueadas após o envio, a correção aparece e o estudante pode seguir para o próximo desafio, mesmo quando erra. A revisão não permite responder novamente.

O progresso é salvo no armazenamento local do navegador. Esta versão não tem autenticação nem registro de tentativas em servidor: outro navegador, outro endereço do site ou a limpeza dos dados do navegador inicia um progresso separado.

## Executar localmente

Sirva a pasta `dist` com um servidor HTTP estático. Por exemplo, com Python instalado:

```sh
python -m http.server 8080 --directory dist
```

Depois abra `http://localhost:8080`.

## Hospedar na Vercel

Importe `Nineb4lls/Math-Nexus` e mantenha a raiz do repositório como diretório do projeto. O arquivo `vercel.json` define:

- Framework: **Other**.
- Diretório de saída: **dist**.
- Comandos de instalação e compilação: desativados.

A importação deve usar a branch `main`. A visibilidade privada do repositório protege o código; o acesso ao site publicado é configurado separadamente na hospedagem. Confirme a proteção desejada antes de compartilhar o novo endereço.

## Fontes

As licenças das fontes DM Sans e Nunito estão em `dist/assets/OFL-DM-Sans.txt` e `dist/assets/OFL-Nunito.txt`.
