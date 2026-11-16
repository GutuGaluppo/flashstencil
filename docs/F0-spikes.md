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

## Registrar resultados

Cole o relatório do spike Bluetooth e a contagem de aprovadas do spike de estilos em
`docs/adr/0001-motor-de-estilos.md` e `docs/adr/0002-impressao-direta.md`.
