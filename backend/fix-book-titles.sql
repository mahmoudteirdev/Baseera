-- One-off: honest titles for 13 books, and "excerpts from" sources for 7 of them.
-- Changes only title and source; stops without changing anything if a published row differs from what was reviewed.
do $$
declare
  r record;
  n int := 0;
  before_text text;
  after_text text;
begin
  select md5(string_agg(slot || (data - 'title' - 'source')::text || (published_data - 'title' - 'source')::text, '' order by slot))
    into before_text from public.content_items where kind = 'book' and published_data is not null;

  for r in select * from (values
    ('qisas-al-anbiya', 'قصص الأنبياء عليهم السلام (الموسوعة الشاملة)', 'قصص الأنبياء عليهم السلام', 'مطابقة لنسخة المكتبة الشاملة (shamela.ws/book/8383) بتحقيق الدكتور عبد الحي الفرماوي', 'مقتطفات من نسخة المكتبة الشاملة (shamela.ws/book/8383) بتحقيق الدكتور عبد الحي الفرماوي'),
    ('riyad-as-saliheen', 'رياض الصالحين من كلام سيد المرسلين (الموسوعة الكبرى)', 'رياض الصالحين من كلام سيد المرسلين', 'مطابقة لنسخة المكتبة الشاملة (shamela.ws/book/9607) بتحقيق الشيخ شعيب الأرنؤوط', 'مقتطفات من نسخة المكتبة الشاملة (shamela.ws/book/9607) بتحقيق الشيخ شعيب الأرنؤوط'),
    ('hilyat-talib-al-ilm', 'حلية طالب العلم (الأبواب المنهجية الكاملة)', 'حلية طالب العلم', 'مطابقة للنسخة المحققة في المكتبة الشاملة (shamela.ws/book/12204)', 'مقتطفات من النسخة المحققة في المكتبة الشاملة (shamela.ws/book/12204)'),
    ('umdat-al-ahkam', 'عمدة الأحكام من كلام خير الأنام (الأبواب الفقهية الموسعة)', 'عمدة الأحكام من كلام خير الأنام', 'مطابقة لنسخة المكتبة الشاملة (shamela.ws/book/21590) بتحقيق الشيخ أحمد شاكر', 'مقتطفات من نسخة المكتبة الشاملة (shamela.ws/book/21590) بتحقيق الشيخ أحمد شاكر'),
    ('ash-shamail-al-muhammadiyyah', 'الشمائل المحمدية والخصائل المصطفوية (الموسوعة الشاملة)', 'الشمائل المحمدية والخصائل المصطفوية', 'مطابقة للنسخة المحققة في المكتبة الشاملة (shamela.ws/book/8381) بتحقيق العلامة الألباني', 'مقتطفات من النسخة المحققة في المكتبة الشاملة (shamela.ws/book/8381) بتحقيق العلامة الألباني'),
    ('ar-raheeq-al-makhtum', 'الرحيق المختوم في سيرة النبي المصطفى ﷺ (الموسوعة الكبرى)', 'الرحيق المختوم في سيرة النبي المصطفى ﷺ', 'مطابقة للنسخة المعتمدة الحائزة على الجائزة الأولى لرابطة العالم الإسلامي (shamela.ws/book/1057)', 'مقتطفات من النسخة المعتمدة الحائزة على الجائزة الأولى لرابطة العالم الإسلامي (shamela.ws/book/1057)'),
    ('hisn-al-muslim', 'حصن المسلم من أذكار الكتاب والسنة (الأبواب الكاملة المحررة)', 'حصن المسلم من أذكار الكتاب والسنة', 'مطابقة لنسخة المكتبة الشاملة (shamela.ws/book/1054) ومؤسسة الجريسي للنشر', 'مقتطفات من نسخة المكتبة الشاملة (shamela.ws/book/1054) ومؤسسة الجريسي للنشر'),
    ('al-bidayah-wan-nihayah', 'البداية والنهاية (الموسوعة الكاملة 21 مجلداً)', 'البداية والنهاية', 'دار هجر — تحقيق د. عبد الله بن عبد المحسن التركي', 'دار هجر — تحقيق د. عبد الله بن عبد المحسن التركي'),
    ('al-jazariyyah', 'المقدمة الجزرية في علم التجويد (كاملة 107 أبيات)', 'المقدمة الجزرية في علم التجويد', 'مطابقة تماماً للنسخة المحققة في المكتبة الشاملة (shamela.ws/book/8499)', 'مطابقة تماماً للنسخة المحققة في المكتبة الشاملة (shamela.ws/book/8499)'),
    ('urjuzah-miah', 'الأرجوزة الميئية في ذكر حال أشرف البرية ﷺ (كاملة 100 بيت)', 'الأرجوزة الميئية في ذكر حال أشرف البرية ﷺ', 'مطابقة تماماً للنسخة المحققة في المكتبة الشاملة (shamela.ws/book/22900)', 'مطابقة تماماً للنسخة المحققة في المكتبة الشاملة (shamela.ws/book/22900)'),
    ('tuhfat-al-atfal', 'تحفة الأطفال والغلمان في تجويد القرآن (المنظومة كاملة 61 بيتاً)', 'تحفة الأطفال والغلمان في تجويد القرآن', 'مطابقة تماماً للنسخة المحققة في المكتبة الشاملة (shamela.ws/book/27361) برواية شيوخ الإقراء', 'مطابقة تماماً للنسخة المحققة في المكتبة الشاملة (shamela.ws/book/27361) برواية شيوخ الإقراء'),
    ('al-aqeedah-at-tahawiyyah', 'متن العقيدة الطحاوية (كاملة بجميع بنودها الـ 105)', 'متن العقيدة الطحاوية', 'مطابقة تماماً للنسخة المحققة في المكتبة الشاملة (shamela.ws/book/21711)', 'مطابقة تماماً للنسخة المحققة في المكتبة الشاملة (shamela.ws/book/21711)'),
    ('manzumat-al-qawaid', 'منظومة القواعد الفقهية الكبرى (كاملة 26 بيتاً)', 'منظومة القواعد الفقهية الكبرى', 'مطابقة تماماً للنسخة المحققة في المكتبة الشاملة (shamela.ws/book/12202)', 'مطابقة تماماً للنسخة المحققة في المكتبة الشاملة (shamela.ws/book/12202)')
  ) as v(slot, old_title, new_title, old_source, new_source)
  loop
    -- What readers see. A draft that already differs from the published copy is left as it is.
    update public.content_items set
      title = case when data->>'title' = r.old_title and data->>'source' = r.old_source then r.new_title else title end,
      source = case when data->>'title' = r.old_title and data->>'source' = r.old_source then r.new_source else source end,
      data = case when data->>'title' = r.old_title and data->>'source' = r.old_source
        then data || jsonb_build_object('title', r.new_title, 'source', r.new_source) else data end,
      published_data = published_data || jsonb_build_object('title', r.new_title, 'source', r.new_source)
    where kind = 'book' and slot = r.slot
      and published_data->>'title' = r.old_title and published_data->>'source' = r.old_source;
    if not found then raise exception 'unexpected current value for %', r.slot; end if;
    n := n + 1;
  end loop;

  select md5(string_agg(slot || (data - 'title' - 'source')::text || (published_data - 'title' - 'source')::text, '' order by slot))
    into after_text from public.content_items where kind = 'book' and published_data is not null;
  if n <> 13 or before_text is distinct from after_text then raise exception 'book text changed, nothing saved'; end if;
end $$;

-- Books whose console draft differs from the published title or source (left untouched above).
select slot, status, published_data->>'title' as published_title, data->>'title' as draft_title, data->>'source' as draft_source
from public.content_items
where kind = 'book' and published_data is not null
  and (data->>'title' is distinct from published_data->>'title' or data->>'source' is distinct from published_data->>'source')
order by slot;
