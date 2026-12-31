/* ملف صغير لإثبات إن القاعدة type-aware شغالة فعلًا */
async function save(x) { return x; }
function bad() { save(1); }            /* no-floating-promises */
function alsoBad() { [1, 2].forEach(async (x) => { await save(x); }); }  /* no-misused-promises */
module.exports = { bad, alsoBad };
