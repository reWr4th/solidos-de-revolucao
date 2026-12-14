# Sólidos de Revolução

Visualizador interativo de sólidos de revolução, com uma interface inspirada no GeoGebra.

**Abrir a aplicação:** https://rewr4th.github.io/solidos-de-revolucao/

## Como funciona

1. **Função ou região geradora** — escreve `y = f(x)` na Entrada da vista Álgebra (por exemplo `x^2 - x + 2`, `f(x) = sqrt(x)` ou `4ln(x+1) - 0.2sen(2x)`), opcionalmente com os limites a seguir a `;` (`x^2; 0 < x < 2`, `1/x; x > 1`). Ou escreve uma **região** com desigualdades em x e y separadas por `;` — a região é a parte do plano que cumpre todas: `x^2 + y^2 < 10` (um círculo), `y > x^2 + 1; y < 3` (entre a parábola e a reta y = 3), `0 < x < 2; 0 < y < x^2`. Também se aceita a forma do Desmos `y > x^2 + 1 {y < 3}` e `≤`/`≥` (`<=`/`>=`). A figura aparece no gráfico 2D, com a região que vai rodar sombreada (fronteira a tracejado quando a desigualdade é estrita).
2. **Eixo de rotação** — paralelo a Ox, a reta `y = c` (por omissão `y = 0`), ou paralelo a Oy, a reta `x = c` (por omissão `x = 0`). Como as funções e as regiões estão no plano xOy, o eixo está sempre nesse plano.
3. **Limites a e b** (funções) — escritos (aceita `pi`, `2pi/3`, `sqrt(2)`… e `inf`/`-inf` para integrais impróprios), com os cursores, ou arrastando os pontos a e b diretamente no gráfico. Numa região, os limites vêm das próprias condições.
4. **Ângulo θ** — de 1° a 360° (por exemplo 240° para ver o interior do sólido). O botão ▶ anima a rotação e a **duração da rotação** (0,5 s a 120 s) define quanto tempo demora: 1 s para uma rotação quase instantânea, 30 s para ver o sólido a formar-se devagar.
5. **Sólido ou superfície** — com **Superfície de revolução** ativo, só o gráfico de f roda e obtém-se a casca (sem bases nem interior), com a face exterior e a interior em cores diferentes.
6. **Gerar sólido 3D** — a simulação mostra o sólido (ou a superfície), as secções de corte, a curva geradora e o eixo de rotação, com volume e área. Em "Aspeto do sólido 3D", a caixa **Eixo de rotação** destaca o eixo (mais grosso, com brilho, setas e a equação). Uma região ilimitada mostra-se truncada no 3D (o volume e a área continuam a ser os do integral impróprio).
7. **Vídeo ou GIF** — grava a rotação de 0° até θ com a duração e o aspeto atuais (grelha, eixos, malha, cores, tema) e transfere um MP4 (H.264: 720p, 1080p ou quadrado, a 30 ou 60 fps) ou um GIF animado (480 × 270, 640 × 360 ou quadrado, a 15 ou 25 fps), com legenda opcional (função, eixo, ângulo e volume a crescer). Cada fotograma é gerado no ângulo exato, por isso o vídeo sai fluido mesmo num computador lento.
8. **Método dos cilindros** — o botão **Método** (ou "Ver como se calcula") mostra de onde vêm as fórmulas: começa com um só cilindro (em Oy, uma casca cilíndrica), que a cada 0,5 s se divide em dois, até 1024 peças (cerca de 5 s); depois os topos suavizam-se em troncos de cone e revela-se o sólido ou a superfície. Um cartão mostra n, a soma dos volumes e o erro em relação ao valor exato, e o painel tem a tabela de convergência. Tem pausa, passo a passo (← →), barra de tempo e **Transferir** em vídeo ou GIF; na superfície de revolução a ilustração é feita de um ângulo que mostra que é uma casca oca (numa superfície fechada, como a esfera, corta-se a metade da frente).

9. **Integração passo a passo** — o botão "Ver integração do volume e da área" (ou "…da área da superfície") monta o integral com R (raio maior) e r (raio menor), encontra a primitiva (regra da potência, substituição, partes, arco-tangente, arco-seno, …), calcula-a nos limites e dá o valor exato quando existe (por exemplo V = 176√2π/15). Nos integrais impróprios (limites infinitos ou assíntotas) mostra o limite e verifica se o volume ou a área são finitos (critério da potência: ∫ 1/xᵖ). Quando não há primitiva elementar, usa o valor numérico.

Outras funcionalidades: vista 2D + 3D lado a lado, vistas da câmara (3D, frente, lado, cima), malha, opacidade, cores, tema escuro, teclado matemático, desfazer/refazer e o botão **Partilhar**, que copia uma ligação com a função e todos os parâmetros.

## A matemática

Com uma função, a região geradora é R = {(x, y) : a ≤ x ≤ b, y entre 0 e f(x)} — a região entre o gráfico de f e o eixo Ox; com uma região, é a própria região. Rodando-a um ângulo θ (em radianos):

| Eixo | Volume | Área |
|---|---|---|
| y = c (paralelo a Ox), anilhas | V = (θ/2) ∫ [R(x)² − r(x)²] dx | A = θ ∫ ρ ds |
| x = c (paralelo a Oy), função: cascas | V = θ ∫ₐᵇ \|x − c\|·\|f(x)\| dx | A = θ ∫ₐᵇ \|x − c\| √(1 + f′(x)²) dx |
| x = c (paralelo a Oy), região: anilhas | V = (θ/2) ∫ [R(y)² − r(y)²] dy | A = θ ∫ ρ ds |

- R é a distância ao eixo do ponto da fatia mais afastado (raio maior) e r a do mais próximo (raio menor; r = 0 se a fatia toca no eixo). Para uma função e c = 0, R = \|f(x)\| e r = 0: V = (θ/2) ∫ f(x)² dx (discos).
- Na área, ρ é a distância ao eixo de cada ponto da curva (numa região, de toda a fronteira) e ds = √(1 + f′(x)²) dx. Para uma função, é a área lateral; os segmentos da fronteira perpendiculares ao eixo dão coroas (θ/2)(R² − r²).
- Com θ = 360° obtêm-se as fórmulas habituais, π ∫ (R² − r²) dx e 2π ∫ x f(x) dx.
- No modo superfície não há volume: só se calcula a área da superfície.
- Se a figura tem pontos dos dois lados do eixo, as duas partes sobrepõem-se ao rodar mais de 180°; a aplicação calcula o volume (e a área) da união, não a soma.
- O antigo eixo Oz foi retirado: é perpendicular ao plano xOy, por isso a figura rodaria dentro do próprio plano e não daria um sólido.
- Os integrais são calculados numericamente (Gauss–Kronrod adaptativo) e f′ é obtida por derivação simbólica. Os integrais impróprios usam a mudança de variável t = 1/u nas caudas e o crescimento da função integranda (∫ 1/xᵖ) para decidir se convergem. Quando o resultado é um múltiplo racional de π, mostra-se também essa forma (por exemplo 176π/15).
- Numa região, cada fatia (vertical em torno de y = c, horizontal em torno de x = c) resolve-se de forma exata quando as condições são polinomiais de grau ≤ 2 na variável da fatia (fórmula resolvente); nas outras (√, ln, sen, 1/x, \|x\|…) por amostragem e bissecção.

### Método dos cilindros (somas de Riemann)

(A animação existe para funções com o eixo y = 0 ou x = 0 e limites finitos; para regiões e eixos deslocados, a integração passo a passo mostra o cálculo.)

Com n faixas de largura Δx = (b − a)/n e x̄ᵢ o ponto médio da faixa i:

| | Peças | Soma | Limite (n → ∞) |
|---|---|---|---|
| Volume, Ox | discos (cilindros) | Vₙ = Σ (θ/2) f(x̄ᵢ)² Δx | (θ/2) ∫ f² dx |
| Volume, Oy | cascas cilíndricas | Vₙ = Σ θ \|x̄ᵢ\| \|f(x̄ᵢ)\| Δx | θ ∫ \|x\| \|f\| dx |
| Área, com cilindros | bandas (Ox) ou anéis (Oy) | Σ θ \|f(x̄ᵢ)\| Δx ou Σ θ \|x̄ᵢ\| Δx | θ ∫ \|f\| dx ou θ ∫ \|x\| dx — **não** é a área |
| Área, com troncos de cone | troncos de f(xᵢ) a f(xᵢ₊₁) | Σ θ ρᵢ √(Δx² + Δyᵢ²) | A = θ ∫ ρ √(1 + f′²) dx |

Os cilindros servem para o volume, mas não para a área: os degraus não acompanham a inclinação da curva. Por isso, no fim, a animação "suaviza" os topos em troncos de cone, cuja soma das áreas tende para a área verdadeira. As somas mostradas são exatas para as peças desenhadas.

## Sintaxe

Regiões: condições com `<` `>` `<=` `>=` (ou `≤` `≥`) separadas por `;`, cadeias como `0 < x < 2`, e restrições entre chavetas `{…}`; uma região pode ter nome (`D: x^2 + y^2 < 10`).

`+ − * / ^`, multiplicação implícita (`2x`, `3sen x`, `(x+1)(x−1)`), `sen` `cos` `tg` `cotg` `arcsen` `arccos` `arctg` `ln` `log` (base 10) `log(b, x)` `exp` `e^x` `sqrt`/`raiz` `cbrt` `nroot(x, n)` `|x|` `pi`. Decimais com ponto (`0.5`) ou vírgula sem espaços (`0,5`).

## Desenvolvimento

O site é um único ficheiro, `index.html`, gerado a partir do código em `src/`:

```bash
npm install
npm test        # testes do interpretador, das regiões, dos integrais e do painel de integração
npm run build   # gera index.html
```

Feito com [three.js](https://threejs.org) (licença MIT) para a vista 3D, [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) (licença MIT) para os vídeos e [gifenc](https://github.com/mattdesl/gifenc) (licença MIT) para os GIF.
