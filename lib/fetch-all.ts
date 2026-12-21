const PAGE = 1000;

type Res<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

/**
 * يجلب كل الصفوف على دفعات: Supabase يرجّع ١٠٠٠ صف كحد أقصى في الطلب الواحد،
 * وبدون هذا تُحسب الأرصدة ناقصة بصمت بعد تجاوز الحد. لا بد من ترتيب ثابت في الاستعلام.
 */
export async function fetchAll<T>(page: (from: number, to: number) => Res<T>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(`تعذّر تحميل البيانات: ${error.message}`);
    out.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return out;
  }
}
