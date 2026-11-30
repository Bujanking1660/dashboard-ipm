export default function EmptyState({ title, steps }: { title: string; steps: string[] }) {
  return (
    <main className="mx-auto grid min-h-screen max-w-xl place-items-center p-6">
      <section className="glass w-full rounded-[32px] p-8">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <ol className="mt-4 list-decimal space-y-2 pl-5 text-[15px] text-ink/80">
          {steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      </section>
    </main>
  );
}
