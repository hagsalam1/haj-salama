# v367 (تراكمية)

- npm test: 387 pass · 0 fail

## الموردين — مسار البيانات الحقيقية
- supBal: لو خريطة «حتى تاريخ» رجّعت صفر والكارت له رصيد حقيقي، بنعرض رصيد الكارت. ده اللي كان بيخلي الجهاد −102,800 يظهر «مسدد · 0».
- HSX._supBalDebug(code): بيرجع rowBalance · liveBalance · compBalance · compExclAdjust · compRebuilt · asOf · supBal — عشان نعرف أي مسار بيستخدمه الجدول الحقيقي.
- HSX._supHeaderCheck() زي ما هي.
