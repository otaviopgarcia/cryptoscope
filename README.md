# CryptoScope

[Painel publicado](https://otaviopgarcia.github.io/cryptoscope/) · [Radar](https://otaviopgarcia.github.io/cryptoscope/#radar) · [Execuções da coleta](https://github.com/otaviopgarcia/cryptoscope/actions/workflows/market.yml)

O CryptoScope compara Bitcoin e Ethereum em reais. A tela inicial mostra a variação acumulada a partir de uma base de 0%. Selecione uma moeda para ver o preço em reais e os indicadores individuais. A seleção de período acompanha a navegação. Use o ponteiro ou as setas do teclado para percorrer o gráfico.

## Como os dados chegam à tela

1. O GitHub Actions executa o coletor Java 21 e Spring Boot a cada dez minutos, sujeito aos atrasos do agendador.
2. O coletor consulta o [CoinGecko](https://www.coingecko.com/en/api) e salva os dados públicos na [branch market-data](https://github.com/otaviopgarcia/cryptoscope/tree/market-data). O contador mensal fica em `usage.json`. Alterações nessa branch não publicam o site de novo.
3. O React lê `market.json` ao abrir a página, a cada cinco minutos e ao clicar no botão de atualização. O cache do GitHub também pode atrasar a leitura. Os horários na tela usam Brasília.
4. Se a leitura falhar, a aplicação conserva o último registro do navegador ou a amostra real incluída na compilação. A data da cotação permanece visível. O painel sinaliza defasagem a partir de 30 minutos.

Os filtros de 7 e 90 dias recortam os históricos de 30 e 365 dias. Para 24h, 7d, 30d e 1a, a base do gráfico é calculada a partir do preço e da variação percentual fornecidos pela mesma leitura da API. Para 90d, o gráfico usa a primeira amostra diária disponível na janela.

## Consumo previsto

| Consulta | Frequência programada | Chamadas em 31 dias |
| --- | --- | ---: |
| 50 maiores por capitalização, em BRL | 10 min | 4.464 |
| Histórico de 24h de BTC e ETH | 1 h | 1.488 |
| Histórico de 30 dias de BTC e ETH | 6 h | 248 |
| Histórico de 365 dias de BTC e ETH | 24 h | 62 |
| Total previsto em operação contínua | | 6.262 |

O coletor reserva a chamada antes de acessar a API, inclusive em tentativas que falham. O teto local é de 8.000 tentativas por mês UTC. A estimativa pode variar com a carga inicial e atrasos. O controle vale para uma instalação com estado persistente. Outros consumidores da mesma chave não entram nesse contador.

A coleta usa o acesso público quando não há chave. Para usar o plano Demo, cadastre `COINGECKO_DEMO_KEY` em **Settings → Secrets and variables → Actions → New repository secret**. Nunca inclua a chave no frontend. Em caso de HTTP 429, a última série válida é preservada e a nova tentativa ocorre na próxima janela daquela série. Confira a execução em Actions. O GitHub pode suspender agendamentos após 60 dias sem atividade no repositório público.

## Radar e alertas

O radar ordena os ativos por variação em 24 horas. É possível pesquisar por nome ou símbolo e ordenar pelos cabeçalhos. O score experimental aparece após formar uma referência de volume com 24 horas de coleta. Ativos novos ou com dados insuficientes ficam sem nota.

| Componente | Pontos máximos |
| --- | ---: |
| Volume de 24h relativo à referência anterior | 25 |
| Variação diária em relação ao BTC | 25 |
| Retornos positivos em 1h, 24h e 7d | 20 |
| Capitalização e volume negociado | 15 |
| Menor amplitude entre mínima e máxima do dia | 15 |

A implementação está em [Radar.java](backend/src/main/java/br/com/cryptoscope/Radar.java). Duas leituras consecutivas com nota de pelo menos 80 e separadas por até 30 minutos geram um evento. O mesmo ativo tem intervalo mínimo de seis horas entre alertas. O histórico público mantém os últimos 50 eventos. As notificações locais dependem de autorização, de uma página aberta e do suporte do navegador. Não há serviço de push em segundo plano.

A pontuação não foi validada por backtesting. As cotações agregadas podem divergir dos preços de execução do Nubank e de outras corretoras. O painel não acessa contas nem envia ordens.

## Desenvolvimento local

Com Node.js 24 e npm, execute a interface a partir da raiz do projeto.

```sh
cd frontend
npm ci
npm run dev
```

O comando `npm run build` valida o TypeScript e gera `dist/index.html`. O frontend usa por padrão o cache público de produção. Para uma fonte independente, configure a URL em `frontend/src/data.ts`.

Com Java 21 e Maven 3.9, execute os testes e uma coleta avulsa a partir da raiz.

```sh
mvn -B -f backend/pom.xml package
java -jar backend/target/collector-0.1.0.jar
```

O diretório padrão é `state/`. A variável `STATE_DIR` permite substituí-lo. Para executar sem rede, defina `IMPORT_DIR` com as respostas brutas da API em `market.json` e nos seis arquivos de histórico, como `bitcoin-1.json`, `ethereum-30.json` e `bitcoin-365.json`. Use um diretório separado do estado.

## Publicação

O workflow [pages.yml](.github/workflows/pages.yml) compila a interface e publica no GitHub Pages quando arquivos do frontend mudam na main. O workflow [market.yml](.github/workflows/market.yml) é independente. Em um fork, ajuste o nome do repositório no agendamento e a URL de dados, prepare a branch market-data com o estado inicial e habilite Pages via Actions.
