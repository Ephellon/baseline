// A program for tests/debugger: a call with a loop, objects, a getter and a throw.
const shop = { name: 'corner', items: [{ name: 'tea', price: 3 }, { name: 'cake', price: 5 }], get count() { return this.items.length; } };
function total(list) {
    let sum = 0;
    for(const item of list)
        sum += item.price;
    return sum;
}
const bill = total(shop.items);
try {
    JSON.parse('{ broken');
} catch(error) {
    shop.error = error.message;
}
bill * 2;
