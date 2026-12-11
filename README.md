# Math Nexus

Jogo educativo de matemática com exploração espacial, planetas, desafios e uma oficina de naves. O projeto usa HTML, CSS e JavaScript, sem etapa de compilação ou dependências de execução.

## Estrutura

- `dist/`: site completo, incluindo imagens, fontes, sons e código.
- `docs/planeta-1-questoes.md`: documentação das questões do primeiro planeta.
- `vercel.json`: configuração para servir a pasta `dist` na Vercel.
- `.openai/hosting.json`: identificação da publicação original no ChatGPT Sites.

## Feedback das respostas

Ao responder, o estudante vê uma animação de acerto ou erro diretamente sobre a tela, com um único pulso, som correspondente e desfoque do conteúdo ao fundo. A animação não exige fechar uma janela. O controle de som do jogo também controla esses efeitos.

Cada questão aceita uma resposta por tentativa da aula. As alternativas ficam bloqueadas após o envio, a correção aparece e o estudante pode seguir para a próxima questão, mesmo quando erra. A revisão não permite alterar respostas.

O próximo planeta só é liberado depois de responder toda a aula com pelo menos 70% de acertos. Na aula inicial de 15 questões, isso significa no mínimo 11 acertos. Abaixo da meta, o resultado permite reiniciar a aula inteira; a nova tentativa começa sem respostas anteriores. O contador de tentativas impede que uma aba antiga misture respostas com uma tentativa reiniciada em outra aba.

Na tela do planeta, o status é amarelo (Pendente) antes de terminar a tentativa, vermelho (Incompleto) ao terminar abaixo da meta e verde (Completo) após aprovação. Clique ou toque no planeta para abrir a aula ou o resultado. Enter e Espaço também abrem a aula; arrastar e as setas continuam girando o planeta. Um pulso discreto indica a área clicável e respeita a preferência por movimento reduzido.

Os registros da versão anterior com respostas individuais são reavaliados pela nova meta. Registros antigos sem respostas verificáveis, ou de outra versão das questões, não comprovam aproveitamento e iniciam a aula pendente.

Ao abrir uma aula em andamento, a nave faz uma aproximação em curva, sobe suavemente, abre três apoios e desce lentamente até pousar antes de exibir a primeira questão pendente. O pouso usa a nave 3D equipada e escala proporcional ao planeta; movimento reduzido abre a atividade sem espera. Planetas aprovados exibem uma bandeira 3D presa à superfície, também recuperada do progresso salvo. A bandeira acompanha a rotação completa do planeta, recebe a iluminação da cena e a sombra do lado noturno, desaparece atrás do globo e ondula com o mastro fixo. O resultado mostra a nota e a quantidade de acertos, sem os textos adicionais de meta e próximo planeta.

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

## Verificação

Com Node.js instalado, execute `node --test tests/lesson-progress.test.cjs`. Os testes cobrem a nota mínima, respostas únicas, repetição da aula, persistência, revisão e sincronização entre abas.

## Fontes

As licenças das fontes DM Sans e Nunito estão em `dist/assets/OFL-DM-Sans.txt` e `dist/assets/OFL-Nunito.txt`.
