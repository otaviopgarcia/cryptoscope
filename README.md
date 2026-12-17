# CryptoScope

[Painel publicado](https://otaviopgarcia.github.io/cryptoscope/) · [Dólar](https://otaviopgarcia.github.io/cryptoscope/#dolar) · [Alertas](https://otaviopgarcia.github.io/cryptoscope/#alertas) · [Radar](https://otaviopgarcia.github.io/cryptoscope/#radar) · [Execuções da coleta](https://github.com/otaviopgarcia/cryptoscope/actions/workflows/market.yml)

O CryptoScope compara Bitcoin e Ethereum em reais. A tela inicial mostra a variação acumulada a partir de uma base de 0%. Selecione uma moeda para ver o preço em reais e os indicadores individuais. A seleção de período acompanha a navegação. Use o ponteiro ou as setas do teclado para percorrer o gráfico.

## Tendência recente

Os cartões e o radar usam as variações de 7 e 30 dias da última coleta. A classificação é **Alta** quando as duas atingem pelo menos +1% e **Baixa** quando ambas ficam em −1% ou menos. Para o dólar, os limites são +0,25% e −0,25%. Nos demais casos, aparece **Indefinida** ou **Sem dados** quando falta uma variação. Os limites são critérios descritivos escolhidos para o painel, sem calibração preditiva.

Ao abrir Bitcoin, Ethereum ou dólar, o painel compara a leitura com semanas que começaram na mesma categoria. A partir da última observação diária completa, percorre até 48 semanas sem sobreposição, usando até um ano de dados. As duas pontas da semana precisam ter preço. Para as referências de 7 e 30 dias do dólar, aceita-se uma cotação até quatro dias antes da data de referência. A seção **Como interpretar** também mostra os resultados de todas as semanas válidas.

O filtro do gráfico não altera os períodos da tendência. A contagem não desconta custos e não estima a probabilidade de lucro. Menos de dez ocorrências recebem um aviso de amostra pequena. Todo o cálculo usa os dados existentes no navegador.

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

A coleta usa o acesso público quando não há chave. Para usar o plano Demo, cadastre `COINGECKO_DEMO_KEY` em **Settings → Secrets and variables → Actions → New repository secret**. Nunca inclua a chave no frontend. As consultas de histórico aguardam 13 segundos cada. Em caso de HTTP 429, o coletor preserva a última série válida e pausa as chamadas à CoinGecko por dez minutos a 24 horas, conforme o cabeçalho `Retry-After`. O instante de liberação fica em `retryAt` no contador público. As chamadas puladas não consomem o orçamento. A série que recebeu o erro volta a ser consultada na próxima janela elegível. O BCB tem agendamento independente. Confira a execução em Actions. O GitHub pode suspender agendamentos após 60 dias sem atividade no repositório público.

## Segurança e requisições

- O navegador consulta o JSON público pelo GitHub Raw, sem credenciais, sem referenciador e sem seguir redirecionamentos. Há uma leitura em andamento por aba, com limite de 12 segundos e 512 KiB. Leituras inválidas preservam o último conjunto válido. Os ícones são carregados de `coin-images.coingecko.com`. A busca e o conversor funcionam no navegador.
- O build calcula o hash SHA-256 do script incorporado para a política de segurança de conteúdo (CSP). Alterações posteriores no script exigem nova compilação. A política de produção permite consultas de dados apenas à URL definida em [market.ts](frontend/src/market.ts).
- O coletor aceita até 1 MiB por resposta e não segue redirecionamentos. A chave opcional vai apenas no cabeçalho de requisições à CoinGecko. Falhas de consulta registram a fonte e, quando disponível, o status HTTP. Os arquivos `market.json` e `usage.json` são públicos. Não inclua dados privados nesses arquivos.
- O envio Web Push usa a inscrição configurada em Actions e aceita destinos HTTPS dos provedores Google, Apple, Mozilla e Microsoft. O site não envia a chave privada ao repositório. A credencial codificada em Base64URL continua sendo secreta. O botão de cópia desaparece após uma cópia bem-sucedida, após cinco minutos ou ao sair da tela. Limpe a área de transferência depois de salvar no GitHub.
- Se houver exposição de uma chave, revogue-a no provedor e substitua o secret correspondente. Para Web Push, remova a inscrição antiga e faça um novo pareamento. Os testes do remetente não entregam notificações.

## Radar e alertas

O radar ordena os ativos por variação em 24 horas. É possível pesquisar por nome ou símbolo e ordenar pelos cabeçalhos. O score experimental aparece após formar uma referência de volume com 24 horas de coleta. Ativos novos ou com dados insuficientes ficam sem nota.

| Componente | Pontos máximos |
| --- | ---: |
| Volume de 24h relativo à referência anterior | 25 |
| Variação diária em relação ao BTC | 25 |
| Retornos positivos em 1h, 24h e 7d | 20 |
| Capitalização e volume negociado | 15 |
| Menor amplitude entre mínima e máxima do dia | 15 |

A implementação está em [Radar.java](backend/src/main/java/br/com/cryptoscope/Radar.java). Duas leituras consecutivas com nota de pelo menos 80 e separadas por até 30 minutos geram um evento. O mesmo ativo tem intervalo mínimo de seis horas entre alertas. O histórico público mantém os últimos 50 eventos. As notificações locais dependem de autorização, de uma página aberta e do suporte do navegador. O Web Push opcional funciona em segundo plano após o pareamento descrito a seguir.

A pontuação não foi validada por backtesting. As cotações agregadas podem divergir dos preços de execução do Nubank e de outras corretoras. O painel não acessa contas nem envia ordens.

## Dólar americano

A aba Dólar usa a [série diária de venda SGS 1 do Banco Central do Brasil](https://dadosabertos.bcb.gov.br/dataset/1-taxa-de-cambio---livre---dolar-americano-venda---diario). A coleta busca 410 dias corridos na primeira execução. Nos dias úteis, a partir das 13h de Brasília, consulta o BCB no máximo a cada duas horas até obter a referência do dia. Feriados podem manter o valor da última publicação. Essas chamadas não usam a franquia da CoinGecko.

A tela indica a data de referência, preserva quatro casas decimais e oferece um conversor sem impostos, spread ou tarifas. As variações tomam por base a última observação publicada até o início de cada janela. As datas são ancoradas ao meio-dia de Brasília apenas para exibição no eixo.

## Parear um celular com o GitHub Actions

Esta instalação atende a um aparelho do administrador do repositório. Os demais visitantes podem consultar o histórico. O site é instalável sem loja de aplicativos.

1. No Android, abra o site pelo Chrome. No iPhone com iOS 16.4 ou posterior, abra o site no Safari, use **Compartilhar → Adicionar à Tela de Início** e inicie pelo novo ícone.
2. Em [Alertas](https://otaviopgarcia.github.io/cryptoscope/#alertas), marque os avisos desejados. Escolha **Parear este aparelho**, permita notificações e toque em **Copiar credencial privada**.
3. Abra [Secrets do repositório](https://github.com/otaviopgarcia/cryptoscope/settings/secrets/actions). Crie um **New repository secret** chamado `CRYPTOSCOPE_PUSH` ou atualize o existente. Cole o conteúdo no campo **Secret** e salve. A credencial contém a inscrição e uma chave privada VAPID criada no aparelho. Nunca compartilhe em mensagens, variáveis públicas, issues, commits ou logs. Substitua o conteúdo da área de transferência após salvar.
4. Abra [Testar Web Push](https://github.com/otaviopgarcia/cryptoscope/actions/workflows/push.yml), selecione **Run workflow** na branch main e confirme. O envio manual testa o aparelho sem consumir cotações. Os testes automáticos usam chaves temporárias e não enviam mensagens.

Para mudar o aparelho ou os eventos, remova a inscrição no celular, refaça o pareamento e substitua o secret. Se perder a credencial antes de salvar, use o mesmo procedimento. Para interromper os envios, remova o secret e cancele a inscrição. 

A rotina compara a leitura anterior com a nova após salvar os dados. Envia uma notificação a cada nova data do dólar e agrupa eventos recentes do radar. A entrega depende do agendamento, das permissões do sistema e do provedor do navegador. Não há repetição automática de envios que falharem. A abertura do aviso direciona à página correspondente.

## Desenvolvimento local

Com Node.js 24 e npm, execute a interface a partir da raiz do projeto.

```sh
cd frontend
npm ci --ignore-scripts
node --test tests/*.test.mjs
npm run dev
```

O comando `npm run build` valida o TypeScript e gera `dist/index.html`. O frontend usa por padrão o cache público de produção. Para uma fonte independente, configure a URL em `frontend/src/market.ts`.

Com Java 21 e Maven 3.9, execute os testes e uma coleta avulsa a partir da raiz.

```sh
mvn -B -f backend/pom.xml package
java -jar backend/target/collector-0.1.0.jar
```

O diretório padrão é `state/`. A variável `STATE_DIR` permite substituí-lo. Para executar sem rede, defina `IMPORT_DIR` com as respostas brutas da API em `market.json` e nos seis arquivos de histórico, como `bitcoin-1.json`, `ethereum-30.json` e `bitcoin-365.json`. Use um diretório separado do estado.

## Publicação

O workflow [pages.yml](.github/workflows/pages.yml) compila a interface e publica no GitHub Pages quando arquivos do frontend mudam na main. O workflow [market.yml](.github/workflows/market.yml) é independente. Em um fork, ajuste o nome do repositório no agendamento e a URL de dados, prepare a branch market-data com o estado inicial e habilite Pages via Actions.
