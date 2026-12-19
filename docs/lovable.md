# Migração de um projeto Lovable

## Preparar a cópia

Conecte o projeto Lovable ao GitHub e faça checkout do código exportado em uma pasta ao lado desta central. Confirme a revisão de origem. Exporte em separado banco, arquivos e configurações autorizadas. A exportação do código não transfere o estado dos serviços contratados.

Execute na raiz do AI Ops com Node 24. A pasta de saída precisa ser nova, fora do projeto analisado.

```bash
npm run lovable -- ../projeto-lovable ./migration-export
```

O comando lê `package.json`, identifica Vite e Supabase, conta arquivos SQL e funções e procura nomes de variáveis em JS e TS de até 2 MB. O inventário é estático e parcial. A ferramenta ignora links simbólicos, conteúdo de `.env*`, pastas de build e dependências. Nenhum script do projeto é executado pelo inventário.

Abra **Migrações → Importar projeto**, selecione `migration-export/report.json`, confira o modelo de dados interno e cadastre a aplicação. O relatório tem o nome técnico do projeto e nomes de variáveis. Revise esses metadados antes de compartilhar o arquivo. O cadastro cria uma estrutura interna de acompanhamento. A cópia da interface original continua no projeto exportado.

## Testar a interface Vite

Para projetos com Vite, `index.html`, `package-lock.json` e script `vite build`, a ferramenta gera um Dockerfile para uma SPA com saída em `dist` e Nginx com fallback para rotas internas. Para outro gerenciador ou saída de build, adapte a receita. Confira também aliases, imports do Lovable, dependências privadas, funções em nuvem e rotas de API.

Revise o código, os scripts npm e o contexto de build. O passo seguinte executa scripts do projeto. Use um ambiente isolado de homologação. Não inclua arquivos sensíveis no contexto. As variáveis VITE são públicas e ficam visíveis no navegador. Forneça somente os valores públicos de homologação exigidos pelo projeto. A chave de serviço do Supabase nunca deve ir para a interface.

```bash
docker build -f migration-export/Dockerfile \
  --build-arg VITE_SUPABASE_URL \
  --build-arg VITE_SUPABASE_PUBLISHABLE_KEY \
  -t projeto-piloto:homologacao ../projeto-lovable

docker run --rm -p 127.0.0.1:3100:80 projeto-piloto:homologacao
```

## Transferir serviços e validar

1. **Inventário**. Mapeie proprietários, domínio, versão, serviços externos, autenticação, cron, webhooks, custos e dependências. Garanta backup e possibilidade de retorno.
2. **Homologação**. Crie infraestrutura isolada e compare build, rotas, recarregamento de páginas internas, uploads e permissões com a origem.
3. **Dados**. Restaure uma cópia autorizada em banco separado. Confira contagens e integridade, RLS, papéis, contas, buckets e políticas de acesso. Planeje a transição de sessões, redefinição de senhas quando necessária e transferência incremental. Nunca execute SQL desconhecido no banco de produção.
4. **Integrações**. Migre funções, filas e rotinas. Reconfigure segredos no servidor, callbacks e serviços de IA. Evite notificações e cobranças reais na homologação. Teste restauração e reversão, compare erros, latência e custos.
5. **Entrada em produção**. Com autorização da equipe, congele escritas ou sincronize as mudanças finais. Verifique a paridade, mude o tráfego gradualmente e monitore. Mantenha a origem disponível durante a janela de reversão acordada. Se necessário, suspenda novas gravações, reconcilie alterações e retorne o tráfego à origem.

Confirme as etapas no painel apenas depois de cada verificação. A lista registra o progresso informado. Ela não altera DNS, credenciais, banco ou implantação.
