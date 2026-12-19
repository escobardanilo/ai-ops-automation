# Central de operações

A central reúne aplicações internas, agentes e automações em uma instalação Next.js 16 com Node.js 24. O módulo de documentos V1 mantém seu esquema Supabase e suas rotas. A aplicação em `/` funciona em português. A interface da V1 continua em inglês.

## Experimente com dados fictícios

```bash
npm ci
npm run dev
```

Acesse [a central local](http://localhost:3000). Sem `OPS_ADMIN_KEY`, a central usa uma amostra identificada como demonstração. O navegador salva a amostra na primeira alteração. Cada navegador tem sua própria cópia. Para recomeçar, apague a chave `aiops-sample-v1` do armazenamento local do site. A central não transfere esses registros ao banco no momento da instalação.

1. Abra **Nova aplicação** e selecione **Energia**. Dê o nome “Propostas solares”, confira os campos e clique em **Criar aplicação**.
2. Em **Automação**, crie a regra “Prioridade comercial”. Escolha o campo **Cliente**, use a palavra “urgente” e a etapa **Proposta**.
3. Adicione um registro com o cliente “Teste urgente”. A regra move o registro para **Proposta**. Confira o evento em **Atividade**. Somente a primeira regra ativa que corresponde ao novo registro é executada, começando pela mais recente.
4. Adicione um campo opcional em **Estrutura**. Filtre os registros e exporte o resultado em JSON.
5. Em **Custos**, informe o custo fixo mensal, o orçamento e simule uma redução da maior despesa. Os valores do painel têm finalidade gerencial.
6. Abra **Criar com IA** ou siga o [guia do ChatGPT](../public/chatgpt.md). Para testar o modo manual, cole o conteúdo de [propostas.json](../public/propostas.json) na aba **JSON**.

## Instalar em servidor próprio

Use um servidor com armazenamento persistente. A central assume um espaço de trabalho e um administrador. Antes de usar dados pessoais ou reais, configure proteção de acesso, retenção, cópias de segurança e as condições de tratamento com os provedores. Não use a demonstração com dados reais.

Gere cada chave separadamente com `openssl rand -hex 32`. Guarde os valores em um gestor de segredos. Para um piloto local, copie `.env.example` para `.env.local` e restrinja o arquivo ao proprietário. A chave administrativa é a senha de entrada. Nunca coloque chaves no Git, em prompts ou em variáveis `NEXT_PUBLIC_*`.

| Variável | Uso |
| --- | --- |
| `OPS_ADMIN_KEY` | Ativa o servidor SQLite e o login da central e das rotas V1. Mínimo de 32 caracteres aleatórios. Sessões assinadas de oito horas. A rotação invalida as sessões. |
| `OPS_CHATGPT_KEY` | Chave Bearer exclusiva das estruturas de aplicações. Opcional. |
| `OPS_INGEST_KEY` | Chave Bearer exclusiva de criação de registros. Opcional. |
| `OPS_DATA_DIR` | Pasta privada do SQLite. Padrão local `.data`. No Compose fica em `/data` no volume `ops-data`. |
| `GROQ_API_KEY` | Geração assistida e agentes de texto com `openai/gpt-oss-20b`. Também usada na V1. |
| `OPS_INPUT_EUR_M`, `OPS_OUTPUT_EUR_M` | Valor em euros por milhão de tokens de entrada e saída. Use ponto decimal e as tarifas contratadas. Sem tarifa o componente vale zero. |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | Acesso da V1, inclusive em Supabase autogerido. A URL pública anterior é aceita como alternativa. Aplique a [migração V1](../supabase/README.md) no ambiente correto. |

Com Docker Compose, execute a partir do repositório, após definir a chave administrativa.

```bash
docker compose --env-file .env.local up -d --build
curl -fsS http://127.0.0.1:3000/api/health
```

Em uma máquina com Node 24, também é possível usar `npm ci`, `npm run build` e `npm start -- --hostname 127.0.0.1`. O volume SQLite deve sobreviver a novas versões. Use uma réplica e disco local com bloqueio de arquivos. Não configure o banco em uma função com disco efêmero.

O Compose publica apenas em loopback. Na frente do servidor, use um proxy HTTPS com limite de requisições e tamanho de uploads, preserve o cabeçalho Host e encaminhe o protocolo de origem. Proteja login e rotas com custo de IA. A configuração de Vercel da V1 não acompanha a instalação. Para compatibilidade com a V1 antiga, quando `OPS_ADMIN_KEY` está ausente as rotas V1 mantêm o acesso anterior, inclusive se o Supabase estiver configurado. Ative a chave antes de expor o serviço com dados.

## Operação e limites

- **Catálogo e dados**. Máximos de 100 aplicações, 20 campos por aplicação, 10 etapas, 5 mil registros no total, 50 agentes e 100 regras. Nomes de campos e etapas são únicos. A extensão preserva campos anteriores. O modelo atende cadastros e fluxos simples. Integrações de telefonia, faturamento, cálculos setoriais e permissões por equipe precisam de módulos específicos.
- **Persistência**. O espaço é um documento transacional em SQLite. A API de administração retorna o estado completo. Escritas concorrentes com revisão antiga são rejeitadas. A aplicação consulta alterações a cada minuto e ao receber foco. Para volumes grandes, normalizar os dados, paginar e aplicar políticas por organização antes de ampliar o piloto.
- **Auditoria**. Uma tabela separada mantém os eventos. A tela mostra os últimos 100. Evite dados pessoais em nomes, descrições, etapas e instruções. As entradas e saídas dos agentes da central não ficam no histórico. A V1 mantém seu próprio histórico de documentos.
- **IA e custos**. O Groq recebe o pedido de criação ou o texto da tarefa e as instruções do agente. A proposta passa por validação e revisão humana. O painel soma aplicações segundo a data de cadastro, agentes atualmente ativos segundo a criação, execuções de regras e chamadas da central. A estimativa reparte o valor mensal atual por 30 dias e adiciona tokens conforme as tarifas vigentes no momento da chamada. Custos da V1, ChatGPT e outros serviços externos não são coletados automaticamente. O orçamento é informativo. Use limites também no provedor.
- **Monitorização**. Consulte `GET /api/health` para testar a aplicação e a leitura local. A resposta 503 indica falha. A tela de integrações verifica a presença das configurações. Monitore disponibilidade dos serviços externos e espaço em disco separadamente.
- **Backup**. Use a API de backup do SQLite ou pare as escritas e faça uma cópia consistente do volume inteiro, incluindo arquivos WAL. Em Node com o utilitário sqlite3, um exemplo é `sqlite3 .data/ops.sqlite ".backup '/caminho-protegido/ops-backup.sqlite'"`. Proteja os backups fora do host, defina retenção e teste a restauração em uma instância isolada. A V1 precisa de backup independente do Supabase. Para reverter uma atualização, pare o serviço, restaure o volume compatível e inicie a imagem anterior.
- **Segurança**. A chave de administração concede acesso total à instância. Para vários operadores implemente identidade individual, MFA e permissões por função. As chaves de integração devem ser diferentes entre si e da chave administrativa. Remova as chaves sem uso. Nenhuma Ação do GPT acessa registros ou executa código no servidor.

## API de entrada

`POST /api/v1/records` aceita um objeto JSON de até 64 KB. Envie o ID visível na URL da aplicação, os rótulos exatos dos campos e valores como textos. Datas seguem AAAA-MM-DD. A primeira etapa é o padrão. As automações ativas são aplicadas também à API. Uma nova chamada cria outro registro, portanto faça a deduplicação no emissor.

```bash
curl -fsS "$OPS_URL/api/v1/records" \
  -H "Authorization: Bearer $OPS_INGEST_KEY" \
  -H 'Content-Type: application/json' \
  --data '{"appId":"ID_DA_APLICACAO","values":{"Cliente":"Teste urgente","Consumo":"245"}}'
```

O [esquema OpenAPI](../public/chatgpt.openapi.json) descreve apenas as rotas de criação e evolução disponíveis ao GPT. Use o [guia de configuração](../public/chatgpt.md) para conectar a instalação externa.

## Verificação

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run test:api
```

O teste de API inicia a versão compilada em loopback, gera chaves efêmeras, verifica a separação de permissões e reinicia a instância para conferir a persistência. A base temporária é removida ao terminar.
