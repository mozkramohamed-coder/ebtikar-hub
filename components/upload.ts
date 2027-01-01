/** رفع مباشر من المتصفح إلى التخزين مع نسبة التقدم */
export function put(url: string, file: File, onProgress: (p: number) => void): Promise<boolean> {
  return new Promise((done) => {
    const x = new XMLHttpRequest();
    const body = new FormData();
    body.append("cacheControl", "3600");
    body.append("", file);
    x.open("PUT", url);
    x.setRequestHeader("x-upsert", "false");
    x.setRequestHeader("apikey", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "");
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    x.onload = () => done(x.status >= 200 && x.status < 300);
    x.onerror = x.onabort = () => done(false);
    x.send(body);
  });
}
