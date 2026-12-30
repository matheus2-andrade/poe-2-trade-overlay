const PRICE = /^(.*\d) (div|caos|ex)(\+?)$/

/** Moeda em que um preço já formatado está: decide a cor dele (classes in-div, in-caos e in-ex). */
export const unitOf = (text: string): string => PRICE.exec(text)?.[2] ?? 'none'

/** Preço já formatado, com a moeda (ou o equivalente entre parênteses) menor que o número. */
export function Price({ text }: { text: string }): React.JSX.Element {
  const [, main, approx] = /^(.+?) \((≈ .+)\)$/.exec(text) ?? [null, text, null]
  const m = PRICE.exec(main)
  return (
    <span className={`money in-${unitOf(main)}`}>
      {m ? (
        <>
          {m[1]}
          <span className="coin"> {m[2]}</span>
          {m[3]}
        </>
      ) : (
        main
      )}
      {approx && <span className="approx"> {approx}</span>}
    </span>
  )
}
