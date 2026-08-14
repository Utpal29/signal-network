/** Three-star rating display. `n` filled of 3. `animate` pops filled stars in. */
export function Stars({ n, size = 18, animate = false }: { n: number; size?: number; animate?: boolean }) {
  return (
    <span className="stars" style={{ fontSize: size }} aria-label={`${n} of 3 stars`}>
      {[1, 2, 3].map((i) => {
        const on = i <= n;
        return (
          <span
            key={i}
            className={`star ${on ? 'on' : ''} ${on && animate ? 'pop' : ''}`}
            style={on && animate ? { animationDelay: `${(i - 1) * 0.18}s` } : undefined}
          >
            ★
          </span>
        );
      })}
    </span>
  );
}
