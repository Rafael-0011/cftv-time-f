Crie uma aplicação web responsiva em **Angular 22** com **PrimeNG** para sincronização de horários e datas entre múltiplas câmeras de segurança (DVR/NVR) com relógios defasados (adiantados ou atrasados em relação ao horário real), **reaproveitando os componentes já existentes na pasta `components/`** (`src/app/components/`) e **atualizando/melhorando o próprio componente no lugar sem criar cópias ou versões duplicadas**.

Use **Standalone Components**, **Angular Signals** (`signal`, `computed`, `effect`) para reatividade instantânea, tipagem estrita em TypeScript e sintaxe moderna do Angular 22 (`@if`, `@for`, `input()`, `output()`).

### 1. Política de Reuso e Atualização In-Place (Sem Cópias)
- **Atualizar o existente, nunca duplicar:** Inspecione a pasta `components/` antes de codificar. Quando um componente já atender total ou parcialmente à necessidade (ex.: modal/dialog, card, formulário, input, botão, tabela ou seletor), **edite e evolua o arquivo original diretamente** (ampliando `input()`/`output()` ou recursos) em vez de criar uma cópia ou variação duplicada.
- **Criar componente novo apenas se necessário:** Só crie um componente novo quando não houver nenhum componente equivalente na pasta `components/`.
- **Estilos e cores (3 tonalidades de verde + preto para textos):**
  - `--verde-claro`: `#E8F5E9` (fundo principal da aplicação e superfícies neutras)
  - `--verde-medio`: `#66BB6A` (superfícies secundárias, bordas, tags de status e realces)
  - `--verde-escuro`: `#1B5E20` (botões primários, cabeçalhos, estados ativos e foco)
  - `--texto-preto`: `#111111` (todos os textos, labels, títulos e valores de data/hora — alto contraste)
  - Centralize cores e variáveis em `styles.scss` e no tema PrimeNG para alterar estilos e cores sem mexer na lógica nem duplicar componentes.

### 2. Data, Hora, Saltos de Dias e Regras de Cálculo (Sem Erros de Borda)
Represente os instantes combinando **Data (`YYYY-MM-DD`)** + **Hora (`HH:MM:SS`)** para não perder o dia quando atrasos ou adiantamentos cruzarem a meia-noite:
- **Parser Defensivo:** Valide horários com Regex estrito `/^([01]\d|2[0-3]):([0-5]\d):([0-5]\d)$/`. Se o campo estiver incompleto ou inválido durante a digitação, não dispare cálculo inválido nem gere `NaN`.
- **Cálculo do Desvio (`offsetSegundos`):**
  - Compare `dataCamera` + `horaCamera` com `dataReferencia` + `horaReferencia`.
  - `offsetSegundos = timestampCamera - timestampReferencia` (negativo = atrasada; positivo = adiantada).
  - Se o desvio absoluto for próximo de 12 horas (`43200s`), exiba alerta de possível inversão AM/PM ou fuso horário.
- **Conversão Entre Câmeras e Pulos de Dias:**
  - Dado o **Dia** e o **Horário do vídeo** vistos na câmera de origem:
    1. Calcule `instanteRealEvento = instanteVideoOrigem - offsetOrigem`.
    2. Para cada câmera `i`, calcule `instanteCam_i = instanteRealEvento + offsetCam_i`.
    3. Retorne **horário (`HH:MM:SS`)**, **data calculada (`DD/MM/YYYY`)** e **indicador de salto de dia** (`Mesmo dia`, `Dia anterior (-1d)`, `Dia seguinte (+1d)` ou `+/- Nd`) para o operador saber qual dia buscar no DVR.
- **Margem de Busca (Pre-roll):** Permita ajuste rápido (`Exato`, `-30s`, `-1m`, `-2m`) sobre o horário calculado.

### 3. Funcionalidades e Fluxos Esperados
1. **Controle de Tempo Global (Tempo Real vs. Tempo Fixo):**
   - Alterna entre **Tempo Real** (data e hora atualizando a cada segundo com cleanup no `DestroyRef`) e **Tempo Fixo** (**input de dia** + **input de horário** `HH:MM:SS` travados manualmente).
2. **Cadastro / Edição de Câmeras (Botão "Adicionar Câmera"):**
   - Campos: **Nome da câmera**, **Dia atual na câmera**, **Horário atual na câmera** (`HH:MM:SS`) + botão **"Capturar Referência Agora"** (congela o horário de referência no instante da leitura), e opcionalmente **Dia e Tempo do vídeo que deseja ver**.
3. **Painel de Sincronização (Calculadora Central):**
   - Seleciona **Câmera de Origem** (ou `"Horário Real"`), **input de dia** e **input de horário do vídeo** (`HH:MM:SS`), margem (`Exato`, `-30s`, `-1m`, `-2m`) e opção de puxar **dia e horário já calculados de outra câmera** para sincronizar todas as demais.
4. **Lista / Cards de Câmeras:**
   - Exibe para cada câmera: nome, desvio (`-00:18:00`, `+00:05:12`, `00:00:00`), **salto de dia** (`Mesmo dia`, `Dia anterior`, `Próximo dia`), data/hora atual da câmera e **data + horário exatos para buscar a gravação**, com ações de **Copiar**, **Usar como base**, **Editar** e **Excluir**.

### 4. Persistência, Integração e Testes Unitários
- **`CameraStorageService`**: gerencia estado com `signal<Camera[]>([])`, persiste no `localStorage` via `effect()`, expõe métodos CRUD (`adicionar`, `atualizar`, `remover`) e mantém ponto de extensão (`apiUrl` opcional) para conectar planilha Google Sheets via `HttpClient`.
- **Testes Unitários (`time-calculator.service.spec.ts`)**: cubra câmeras atrasadas, adiantadas, conversão cruzada, virada de dia para trás (`-1d`), virada de dia para frente (`+1d`), margem de busca e entradas inválidas/incompletas.
- Use módulos do PrimeNG conforme necessário (`ButtonModule`, `CardModule`, `InputTextModule`, `InputMaskModule`, `DatePickerModule`, `SelectButtonModule`, `SelectModule`, `DialogModule`, `TagModule`, `ToastModule`, `ConfirmDialogModule`).

### 5. Área de Cópia, Impressão e Registro de Ocorrências (WhatsApp / Bloco de Notas)
Como o estado inicial fica salvo no navegador, inclua uma área dedicada para exportar e registrar o que foi apurado sem perder o contexto:
- **Registro de Ocorrência (Input de Texto + Horário):** Adicione um campo de texto livre (`p-inputtext` ou `p-textarea`) para anotar **o que ocorreu no tempo** (ex.: *"Entrega de material no portão"*, *"Movimentação suspeita na doca"*), vinculando automaticamente a data e o horário calculados/selecionados.
- **Área de Cópia e Impressão:**
  - Monte um resumo formatado em texto puro (pronto para colar no **WhatsApp** ou **Bloco de Notas**) contendo: referência de tempo (Tempo Real ou Tempo Fixo), câmera de origem, horário/dia calculado por câmera, margem aplicada e a anotação do que ocorreu.
  - Inclua botões de **Copiar Resumo** (com feedback visual via `p-toast`), **Limpar/Editar Texto** e **Imprimir** (`window.print()`, com estilo de impressão limpo mostrando apenas os dados e ocorrências relevantes).
  - Mantenha um histórico/lista simples das ocorrências salvas na sessão/navegador (`localStorage`) para consulta rápida e cópia individual ou em lote.

  ### 6. Área de Relato Padronizado por Escopo (Layout Pronto)
Adicione uma seção dedicada à geração de relatos estruturados com modelos pré-definidos para manter padrão de escrita sem precisar montar o texto do zero:
- **Seletor de Escopo (Padrão / Sem Escopo Fixo):** Permita escolher entre escopos prontos — como **Câmera com defeito**, **Acidente**, **Furo (falha/brecha/omissão)**, **Má conduta** — e também a opção **Sem escopo / Livre** (sem cabeçalho ou estrutura rígida).
- **Campos de Preenchimento:**
  - **Nome do DVR** (ou identificação do gravador/canal/câmera vinculada).
  - **Escopo selecionado** (preenchido automaticamente conforme a escolha, ou livre quando em *"Sem escopo"*).
  - **O que ocorreu / Data e Horário** (puxando ou permitindo ajustar a data e o horário do evento/vídeo já calculados).
  - **Descrição ("o que foi e como foi"):** campo de texto (`p-textarea`) para detalhar os fatos, sequência do ocorrido e observações.
- **Montagem Automática do Layout de Texto:**
  - Gere automaticamente um bloco de texto limpo e legível seguindo o layout escolhido (ex.: título/escopo, DVR, data/horário, o que ocorreu e descrição detalhada), permitindo edição manual antes de copiar ou imprimir.
  - Integre esse texto gerado diretamente à **área de cópia (WhatsApp / bloco de notas)**, **impressão (`window.print()`)** e **histórico salvo no navegador (`localStorage`)**, reaproveitando os componentes já existentes na pasta `components/` e a paleta verde + preto sem criar componentes duplicados.

  ### 7. Conferência de Continuidade do DVR ("Ainda Está Batendo?")
Como o tempo avança enquanto o site fica fechado, salve junto com cada câmera/DVR o **desvio calculado (`offsetSegundos`)**, a **data e hora reais da última conferência (`ultimaConferenciaEm`)** e uma **tolerância configurável** (ex.: `15s` ou `30s`):
- **Hora Esperada do DVR:** A qualquer momento (em Tempo Real ou Tempo Fixo), o site calcula qual horário o DVR deve estar marcando agora (`horarioReferencia + offsetSegundos`, considerando a data/virada de dia).
- **Fluxo "Conferir Agora" no Card/DVR:**
  - Permite informar o **dia e horário que o DVR está marcando agora** (ou usar o relógio atual da câmera quando o desvio não mudou).
  - Compara o horário informado com a **hora esperada**:
    - **Dentro da tolerância:** marca como **"Horário batendo"** e atualiza apenas a data/hora da última conferência.
    - **Fora da tolerância:** exibe a **diferença encontrada** (ex.: `+00:01:15` ou `-00:00:45`) e oferece ação rápida para **atualizar o `offsetSegundos`** com o novo valor ou **manter o anterior** sabendo da variação.