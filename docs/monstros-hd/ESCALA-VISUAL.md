# Escala visual dos monstros

Use a mesma câmera e a mesma linha de chão no mapa. As referências de corpo são o Visual Completo do Luffy, 105 unidades de jogo, e o do Coby, 96. As dimensões das folhas HD não definem o tamanho em cena. Compare os pixels visíveis, não o retângulo transparente. Preserve largura, peso, postura e a altura relativa do personagem; não uniformize as silhuetas.

- Alvida: aumento visual de 84 para 104, sem mudar colisão, seleção, alcance, âncora de combate ou cadência. A barra acompanha a altura desenhada.
- César, Cocox e Bananawani: preservar o porte pequeno natural, mas verificar a silhueta em contraste com o cenário e evitar que partes importantes sumam nas animações.
- Oars, Little Oars Jr., Kuma, Pacifista e outros naturalmente grandes continuam com o porte maior. Não achatar a altura para caber no padrão dos humanoides.
- Formas alternativas, masmorras e semanais são linhas de auditoria separadas, mesmo quando reutilizam a mesma arte.

O [inventário de escala](escala-visual-monstros.csv) mede o primeiro quadro de repouso Sul de cada uma das 68 entradas do escopo atual, usando o raster original e a escala do respectivo renderizador. “Altura configurada” vem da configuração, quando aplicável. “Repouso Sul medido” descarta pixels de alfa residual abaixo de 31; um acessório ou proporção especial pode fazer a medida divergir do número de configuração. O valor da prévia HD vem do atlas de auditoria, não de um teste no servidor. O gráfico de comparação foi inspecionado localmente; não houve deploy nem teste no beta.

Para fechar cada arte: conferir as quatro direções e as ações de cada modo (cinco na masmorra; no semanal, quatro básicas mais dois especiais e sem clipe de dano), a linha dos pés, a leitura na escala do mapa e o alcance do desenho nos quadros de ataque. Só registrar alteração de escala no jogo quando a configuração que efetivamente renderiza estiver no PR.
