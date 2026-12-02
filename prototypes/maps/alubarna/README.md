# Alubarna — cidade real com ambiente vivo

Prévia navegável da apresentação modular de Alubarna no PR #422. A página usa o renderer `MareAlubarnaLiving`, a geometria vigente de `MareAlubarnaCityLayout.source` e a navegação real de `MareWorld`. O terreno, os objetos e os efeitos vêm dos módulos da raiz; as artes não são duplicadas nesta pasta.

## Abrir a prévia

Na raiz do repositório, execute:

```bash
python -m http.server 8000
```

Abra `http://localhost:8000/prototypes/maps/alubarna/`.

## Exploração

- Caminhe com **WASD**, **setas**, clique ou toque em um caminho livre. No celular, use também o controle direcional.
- **Visão geral** mostra a cidade inteira; **Seguir** acompanha o personagem. A tecla **M** alterna entre as duas vistas.
- A câmera começa em **100%**; os botões de zoom ajustam de **90% a 110%**, em passos de 5%.
- **Ambiente ativo/pausado** controla os efeitos do cenário. A tecla **P** faz a mesma alternância. A preferência de movimento reduzido mantém o ambiente parado.
- **Voltar à chegada** retorna ao spawn existente da cidade.
- A placa pode ser recolhida. No celular ela começa recolhida para liberar espaço de exploração.
- O seletor permite revisar os cinco destinos existentes, de `alubarna-01` a `alubarna-05`. A posição atual permanece quando continua válida no destino escolhido; a navegação usa a mesma geometria vigente.

O relógio da prévia para quando a aba fica oculta. O renderer recebe o estado de pausa e mantém a pose ambiental, sem recuperar o intervalo ao retornar. O personagem usa seis PNGs existentes de Luffy em `../dawn/assets/luffy/`, com os metadados de escala e âncora atuais; oeste espelha leste.

## Escopo

Esta página é uma revisão local do cenário. Não carrega contas, saves, inventário, recompensas, monstros nem combates e não altera os encontros dos cinco destinos. A troca no seletor serve à inspeção do mapa e não realiza viagem online.

Os objetos e o personagem usam a ordenação por profundidade do jogo. Colisões, piso, chegada e retorno vêm de `MareMapExports.build(id)` e `MareWorld.Navigation`; a página não define uma segunda malha de navegação.

## Arquivos e validação

- `index.html`: HUD compacto, controles, acessibilidade e carregamento dos módulos locais.
- `demo.js`: exploração, câmera, cinco destinos e desenho com o renderer do jogo.
- `README.md`: abertura e limites desta prévia.

Verificação sintática:

```bash
node --check prototypes/maps/alubarna/demo.js
```

A inspeção de imagens Canvas do renderer não substitui um playtest da interface no navegador. A entrega deve registrar separadamente os testes de renderização, a navegação e eventual validação do HUD em desktop e celular.

Nesta implementação foram conferidos a sintaxe JavaScript, os caminhos de todos os scripts, os seis PNGs existentes de Luffy e a ausência de IDs HTML duplicados. Um smoke funcional em VM, com limites do DOM simulados e Canvas real, carregou o renderer e os assets e verificou os cinco destinos preservando posição, os limites de zoom, uma rota real até o portão, pausa ambiental, aba oculta e movimento reduzido. Isso valida os controladores e a integração; não confirma o layout CSS ou a interação em um navegador real.

O exportador pode fornecer os sprites por `ALUBARNA_EMBEDDED.images[filename]`. Sem esse objeto, a prévia usa os caminhos locais já existentes em Dawn.
