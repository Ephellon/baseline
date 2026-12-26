# Code

JavaScript goes through the highlight folder's highlighter:

```js
// a comment
const total = items.reduce((sum, item) => sum + item.price, 0n);
class Counter { #count = 0; increment() { return ++this.#count; } }
```

```python
def greet(name: str) -> str:
    """A docstring."""
    return f"Hello, {name}!"  # a comment
```

```sql
select id, name from users where active = TRUE -- a comment
```

```bat
@echo off
REM a comment
:: another comment
if exist "%TEMP%\x.txt" del "%TEMP%\x.txt"
```

```powershell
Get-ChildItem -Path $HOME | Write-Output
$items = @(1, 2) # a comment
```

```unknown
painted gray, as a language it does not know
```

    indented code

A code line longer than the page keeps the rules inside the page:

```
a line of code far longer than sixty columns, which the rules above and below must not follow
```

> A fence in a quote:
>
> ```
> its rules fit the quote, which is two columns narrower than the page itself
> ```
