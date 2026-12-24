# Fôlego

App de gestão financeira pessoal. Mostra quanto sobra em cada um dos próximos 12 meses e até quando segurar os gastos.

> https://carlosmorais-git.github.io/folego-app/

É um PWA estático: não tem backend nem passo de build. Os dados ficam no `localStorage` do navegador.

## Publicar no GitHub Pages

1. Suba estes arquivos na raiz de um repositório.
2. Em **Settings > Pages**, escolha **Deploy from a branch**, branch `main`, pasta `/ (root)`.
3. Abra o endereço que o GitHub mostrar. No celular, use a opção de instalar ou adicionar à tela inicial.

## Rodar no computador

```
python3 -m http.server 8000
```

Depois abra http://localhost:8000. Abrir o `index.html` direto com dois cliques não funciona, porque o app usa módulos JavaScript.

## Passar os dados de um aparelho para outro

Toque em **Exportar** em um e em **Importar** no outro. Importar **substitui** tudo o que está no aparelho; não junta os dois. Antes de confirmar, o app mostra a data da última edição de cada lado.

**Não suba o arquivo exportado para o repositório.** Ele tem seus dados financeiros. O `.gitignore` já ignora arquivos `.json`.

## Arquivos

- `app.js`: cálculos, estado e tela
- `style.css`: fontes e estilos gerais
- `sw.js`: funcionamento offline
- `vendor/`: Preact e htm, com as licenças

## Licença

[MIT](LICENSE). Preact, htm e as fontes Bricolage Grotesque e Figtree têm licenças próprias, reunidas em `vendor/LICENCAS.txt`.
