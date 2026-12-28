const PRICE = /^(.*\d) (div|caos|ex)$/

/** Moeda em que um preço já formatado está: decide o peso visual da etiqueta. */
export const unitOf = (text: string): string => PRICE.exec(text)?.[2] ?? 'none'

/** Preço já formatado, com o número em destaque e a moeda (ou o equivalente entre parênteses) menor. */
export function Price({ text }: { text: string }): React.JSX.Element {
  const [, main, approx] = /^(.+?) \((≈ .+)\)$/.exec(text) ?? [null, text, null]
  const m = PRICE.exec(main)
  return (
    <>
      {m ? (
        <>
          {m[1]}
          <span className="coin"> {m[2]}</span>
        </>
      ) : (
        main
      )}
      {approx && <span className="coin"> {approx}</span>}
    </>
  )
}
