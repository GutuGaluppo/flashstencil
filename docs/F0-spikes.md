# Fase 0: spikes

Duas frentes independentes, duas semanas no total. O resultado decide o resto do plano.

## Spike de estilos (`#estilos`)

**Pergunta:** o motor de linhas chega perto da qualidade da referência?

**Como testar**

1. Reúna 12 fotos: retrato, animal, ilustração, flor, objeto, foto escura, foto com fundo complexo.
2. Escolha todas em "Escolher fotos" e ajuste Detalhe, Limiar, Espessura e Limpeza.
3. Marque "Aprovada" nas que você tatuaria. Baixe os PNGs bons para o conjunto dourado.

**Aceite:** 8 de 12 aprovadas, cada uma em menos de 20 s no seu Mac.

**Se não passar:** testar um modelo de linhas em ONNX (Informative Drawings, Anime2Sketch, TEED ou
PiDiNet, confirmando a licença do checkpoint) antes de seguir.

**Estado atual:** Outline por XDoG e Engraving por halftone de linhas retas. Hatching que segue o
fluxo da forma e remoção de fundo por ONNX ainda não existem. Vetorização para SVG também não.

## Spike Bluetooth (`#bluetooth`)

**Pergunta:** a M08F aceita impressão direta pelo Chrome?

**Como testar**

1. No Mac, abra o Chrome em `http://localhost:5173/#bluetooth` com a impressora ligada.
2. Antes de usar a página, liste os serviços com o nRF Connect e anote os UUIDs. Cole os que
   faltarem em "UUIDs extras de serviço", porque o Chrome só expõe serviços declarados.
3. Clique em "Procurar impressora", conecte e veja a tabela de características.
4. Escolha uma característica com escrita e envie bytes simples. Depois envie a folha de teste.
5. Se o app oficial da Phomemo imprimir mas esta página não, capture o tráfego do app (log HCI
   do Android com Wireshark, ou PacketLogger no iOS) e copie a sequência de comandos.
6. Meça o quadrado de 100 mm da folha de teste e anote o fator de calibração.

**Aceite (gate):** uma imagem de teste de 1 bit sai da M08F pelo Chrome com escala correta.

**Se não passar:** a F2 volta a 2 semanas e a impressão segue por PDF e driver do macOS, com PNG
de 1 bit como reserva.

**Aviso:** o comando `GS v 0` usado na folha de teste é o ESC/POS comum e **não está confirmado**
para o M08F. Os campos de bytes antes e depois do raster existem para você testar comandos de
início e avanço de papel. O relatório copiável registra o que funcionou.

## Descobertas (nRF Connect, 16 nov 2026, firmware 1.2.1)

O M08F anuncia o nome `M08F` e o serviço `FEE7`, e expõe GATT. Isso confirma que ele fala BLE e que
Web Bluetooth é viável. Passam os dois primeiros itens do gate.

| Serviço                                | Característica                         | Propriedades                          |
| -------------------------------------- | -------------------------------------- | ------------------------------------- |
| `FF00`                                 | `FF02`                                 | Write, Write Without Response         |
| `FF00`                                 | `FF01`                                 | Notify                                |
| `FF00`                                 | `FF03`                                 | Notify                                |
| `FF10`                                 | `FF11`, `FF12`                         | Write Without Response, Notify        |
| `FF80`                                 | `FF82`                                 | Write, Write Without Response         |
| `FF80`                                 | `FF81`                                 | Notify                                |
| `18F0`                                 | `2AF1`                                 | Write, Write Without Response         |
| `18F0`                                 | `2AF0`                                 | Notify                                |
| `49535343-FE7D-4AE5-8FA9-9FAFD205E455` | `…-6DAA-…`                             | Write                                 |
| `49535343-FE7D-4AE5-8FA9-9FAFD205E455` | `…-8841-…`                             | Write, Write Without Response         |
| `49535343-FE7D-4AE5-8FA9-9FAFD205E455` | `…-1E4D-…`                             | Notify                                |
| `E7810A71-73AE-499D-8C15-FAA9AEF0C3F2` | `BEF8D6C9-9C21-4C9E-B632-BD58C1009F9F` | Write, Write Without Response, Notify |
| `FEE7`                                 | `FEC7`                                 | Write                                 |
| `FEE7`                                 | `FEC8`                                 | Indicate                              |
| `FEE7`                                 | `FEC9`                                 | Read                                  |

Os nomes "Electric Current Statistics" do nRF Connect para `2AF1` e `2AF0` são só rótulos de UUIDs
padrão reaproveitados. Não significam nada aqui.

**Hipótese principal:** os dados vão em `FF02` e as respostas chegam em `FF01` e `FF03`. É o mesmo
desenho do [pyphomemo](https://github.com/mkuhlmann/pyphomemo) para o M110, que escreve em blocos
de 128 bytes. A página já escolhe `FF02` sozinha e assina `FF01` e `FF03` ao conectar.

**Pista de protocolo:** o último valor lido em `FF01` é uma sequência de mensagens que começam com
`1a`, e uma delas carrega o número de série em ASCII. O
[phomemo-tools](https://github.com/vivier/phomemo-tools) lista mensagens `1a 04`, `1a 07`, `1a 08`
e `1a 09` como respostas do M02. Então o M08F parece falar o mesmo dialeto Phomemo, com comandos
`1b 4e`, `1f 11` e `1f f0`. O M08F não aparece nesse projeto, então a sequência certa de início,
raster e fim ainda precisa ser descoberta.

**O que falta:** achar o conjunto de comandos que faz uma folha A4 sair. Caminhos, do mais barato
ao mais caro:

1. Testar os presets "Estilo M110" e "Estilo M02" da página com a folha de teste.
2. Registrar o que o app oficial envia durante uma impressão (log HCI do Android com Wireshark, ou
   PacketLogger no iOS) e copiar a sequência.
3. Se nada imprimir, cair para PDF e driver do macOS, como no plano.

## Resultado do spike Bluetooth (16 nov 2026)

**Gate aprovado, 6 de 6.** A folha de teste saiu inteira pelo Chrome, sem driver, e o quadrado de
100 mm mediu 100 mm na régua. O fator de calibração inicial do perfil da M08F é 1,00.

- Impressora: Phomemo M08F, firmware 1.2.1, papel Liumate.
- Caminho confirmado: Web Bluetooth no Chrome, escrita em `FF02`.
- A F2 mantém 3 semanas e o Bluetooth direto passa a ser o caminho padrão de impressão.

**Configuração que funcionou**

| Item                          | Valor                                                                                          |
| ----------------------------- | ---------------------------------------------------------------------------------------------- |
| Presets                       | "Estilo M110" e "Estilo M02" funcionaram, os dois. Nenhum byte digitado à mão.                 |
| Bytes antes do raster         | M110: `1b 4e 0d 05 1b 4e 04 0f`. M02: `1b 40 1b 61 01 1f 11 02 04`.                            |
| Bytes depois do raster        | M110: `1f f0 05 00 1f f0 03 00`. M02: `1b 64 02 1b 64 02 1f 11 08 1f 11 0e 1f 11 07 1f 11 09`. |
| Comando de raster             | `GS v 0` (`1d 76 30 00`), faixas de 64 linhas                                                  |
| Característica de escrita     | `FF02`, escrita sem resposta (a opção "com resposta" ficou desmarcada)                         |
| Folha de teste                | 1632 × 1199 pontos (204 × 150 mm) em papel A4, cerca de 239 KB                                 |
| Tempo de envio                | 42,2 s a 5,6 KB/s, limitado pela pausa entre blocos                                            |
| Largura útil                  | 204 mm confirmada: a moldura saiu inteira                                                      |
| Notificações em `FF01`/`FF03` | Não registradas neste teste                                                                    |

**Estimativa para uma folha A4 inteira:** 1632 × 2374 pontos são cerca de 484 KB, então perto de
86 s com os ajustes atuais. Para baixar isso, testar blocos maiores e pausa menor, e ver até onde
a impressora aguenta sem perder dados.

**Ainda por testar**

1. Enviar a folha **sem nenhum preset** (campos vazios), para saber se o raster sozinho basta.
2. Variar densidade (`1b 4e 04 NN`, de 01 a 0f) e velocidade (`1b 4e 0d NN`, de 01 a 05) no papel
   Liumate, para achar o contraste certo para transferência.
3. Testar linhas de 0,25 e 0,375 mm e ver qual transfere melhor.
4. Verificar se a folha sai inteira da impressora ao fim ou fica presa. Decide se o avanço de papel
   do rodapé M02 (`1b 64 02`) é necessário.

## Registrar resultados

Cole o relatório do spike Bluetooth e a contagem de aprovadas do spike de estilos em
`docs/adr/0001-motor-de-estilos.md` e `docs/adr/0002-impressao-direta.md`.
