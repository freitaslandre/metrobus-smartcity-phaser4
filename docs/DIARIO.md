# Diário de Desenvolvimento — MetroBus: Smart City

- **Unidade Curricular:** Sistemas Multimédia (2026–2027)
- **Curso:** Engenharia da Computação Gráfica e Multimédia (UNIPVC – ESTG)
- **Estudante:** André Freitas (N.º 33782)
- **Tema:** Cidades Inteligentes e Mobilidade Autónoma
- **Repositório Git:** https://github.com/freitaslandre/metrobus-smartcity-phaser4

---

## Sessão 1 — 17 de novembro de 2026

**Objetivo:** Conceção do jogo, definição dos requisitos técnicos do tema, elaboração dos protótipos de baixa fidelidade, criação do repositório Git e redação do Relatório Inicial.

**Atividades realizadas:**
- Analisei o enunciado do trabalho prático e alinhei a mecânica principal do jogo (MetroBus: Smart City) com o tema sorteado (Cidades Inteligentes e Mobilidade Autónoma).
- Defini os dois conceitos técnicos obrigatórios a implementar nas regras do jogo:
  1. **Infraestrutura Inteligente (V2I e Smart Grid):** semáforos adaptativos que dão prioridade ao transporte público mediante sensores de zona, e gestão dinâmica da bateria do autocarro elétrico com postos de carregamento.
  2. **Mobilidade Autónoma (Tráfego Conectado V2V e Roteamento Dinâmico):** veículos autónomos com manutenção automática de distância de segurança e recálculo de rotas alternativas em tempo real no minimapa perante bloqueios aleatórios na via.
- Estruturei a progressão em 2 níveis base (Cidade Calma e Muita Gente), prevendo um 3.º nível (Hora de Ponta) como extra, a mecânica de passageiros sob pedido (On-Demand) e a arquitetura modular em classes JavaScript (`Bus`, `TrafficCar`, `TrafficLight`, `Pedestrian`, `RoutePlanner`, `HUD`).
- Desenhei à mão os protótipos de baixa fidelidade (Menu Inicial e Ecrã de Jogo) e fotografei-os para inclusão no relatório.
- Criei o repositório remoto no GitHub (`metrobus-smartcity-phaser4`) e concluí a redação do Relatório Inicial para submissão até 18 de novembro.

**Problemas:**
- Dúvida inicial sobre como garantir que o jogo não fosse apenas visualmente temático, mas que integrasse mecânicas reais de cidades inteligentes sem comprometer a jogabilidade nem o prazo.
- Necessidade de ajustar a orientação e a legibilidade das fotografias dos esboços no documento final.

**Solução:**
- Integrei os sistemas V2I, V2V e Smart Grid diretamente nas condições de vitória/derrota e na pontuação (prioridade nos semáforos, necessidade estratégica de carregamento e desvio de bloqueios).
- Optei por utilizar o motor Arcade Physics em vez de Box2D, por ser mais simples para um jogo 2D top-down e facilitar a deteção de zonas/sensores.

**Decisões:**
- Fixar a arquitetura base antes da entrega do Relatório Inicial, uma vez que não são permitidas alterações ao jogo após 18 de novembro.
- Iniciar na próxima sessão a configuração base do projeto em Phaser 4, a estrutura de Scenes (`MainMenu`, `Game`, `GameOver`) e o mapa da cidade.

**Utilização de Inteligência Artificial:**

| Ferramenta | Finalidade | Resultado utilizado e decisões do estudante |
|---|---|---|
| Google Gemini | Validação dos requisitos para a ideia. | Adaptei o conceito para condução de autocarro elétrico com câmara de seguimento e minimapa, desenhei os meus próprios protótipos à mão e ajustei o texto para refletir as funcionalidades que pretendo implementar. |
| Claude (Anthropic) | Revisão do Relatório Inicial face ao enunciado, correção de gralhas e do texto da secção do protótipo, e apoio na criação do repositório, do README e deste diário. | Aceitei as correções (regras de pontuação e vidas, conceitos 1 e 2 mais claros, Nível 3 como extra, indicação do VirtualJoystick). |

---

## Sessão 2 — 4 de dezembro de 2026 (manhã)

**Objetivo:** Configuração base do projeto em Phaser 4 e estrutura de Scenes (pré-carregamento, menu e jogo), com os efeitos sonoros.

**Atividades realizadas:**
- Clonei o repositório e criei a estrutura de pastas (`css/`, `js/`, `js/scenes/`, `lib/`, `assets/`, `tools/`).
- Adicionei o Phaser 4.2.1 como cópia local em `lib/phaser.min.js`, para o jogo funcionar sem ligação à internet e ficar sempre na mesma versão.
- Criei o `index.html` (carrega primeiro o Phaser e depois o código do jogo como módulo ES), o `css/style.css` (jogo a ocupar a janela, sem margens nem scroll) e o `js/phaser.js`, que liga o Phaser global aos módulos.
- Criei o `js/config.js` com todas as constantes do jogo (dimensões, grelha da cidade, autocarro, pontuação, bateria e parâmetros dos 3 níveis).
- Configurei o jogo no `main.js` com `Scale.FIT` (proporção 16:9 em qualquer ecrã) e Arcade Physics.
- Criei as cenas `PreloadScene` (barra de progresso com o nome do ficheiro a carregar), `MenuScene` (título animado com tween, botão JOGAR e tecla Enter) e `GameScene` (provisória, com ESC para voltar ao menu).
- Adicionei os efeitos sonoros e a música em `assets/audio/`, gerados por síntese com o script `tools/gen_audio.py` (sons originais, sem ficheiros externos).

**Problemas:**
- Ao abrir o jogo não aparecia nada: o `index.html` e o `style.css` tinham ficado vazios.
- No `main.js`, o import da cena de pré-carregamento estava escrito `preLoadScene.js`, mas o ficheiro chama-se `PreloadScene.js`.
- O VS Code mostrava centenas de avisos no `phaser.min.js`.

**Solução:**
- Preenchi o `index.html` e o `style.css`.
- Corrigi o nome no import. No Windows funcionaria na mesma, porque o sistema não distingue maiúsculas de minúsculas, mas num servidor Linux/Mac o jogo não arrancaria.
- Os avisos vêm do analisador do editor a ler a biblioteca minificada (todo o código numa só linha). O ficheiro é o oficial e não deve ser editado; fechar o separador faz os avisos desaparecerem.

**Decisões:**
- Construir o jogo de forma incremental, com um commit por funcionalidade, e testando o código antes de avançar.
- Gráficos: tudo o que se move (autocarro, carros, peões, semáforos, carregadores, barreiras) em spritesheets PNG ligadas ao código; o mapa em Tilemap com um tileset PNG, mas com a disposição gerada por código, para a cidade mudar em cada jogo (não é usado um mapa fixo feito no Tiled). Botões, HUD e minimapa desenhados por código.
- Comentários a explicar o que o código faz e porquê.

**Utilização de Inteligência Artificial:**

| Ferramenta | Finalidade | Resultado utilizado e decisões do estudante |
|---|---|---|
| Claude (Anthropic) | Revisão do código-base do jogo a partir do Relatório Inicial, organizado em passos incrementais; geração dos sons por script; explicação do funcionamento de cada ficheiro e ajuda a resolver os erros. | Revi todo o código passo a passo, e testei cada parte antes de fazer commit, corrigi os erros encontrados (ficheiros vazios, nome do import) e decidi a abordagem gráfica (spritesheets PNG para os elementos móveis e mapa procedimental). |

---