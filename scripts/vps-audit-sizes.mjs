import { Client } from "ssh2";

const sql = `
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema='public' AND table_name='restaurant_menu_sizes'
ORDER BY ordinal_position;

SELECT c.name AS category, p.name, s.size_name, s.price, s.sort_order
FROM restaurant_menu_sizes s
JOIN products p ON p.id = s.product_id
JOIN categories c ON c.id = p.category_id
WHERE p.name IN ('Hot & Spicy','Flame9 Signature','Flame9 Crust','Kabab Stuff Crust','Flame9 Pasta','Honey Wings','Pizza Fries','Soft Drink','Water','Crispy Drumsticks (w/ Dip)','Make Your Own Burger')
ORDER BY c.name, p.name, s.sort_order;

SELECT c.name, COUNT(DISTINCT p.id) products, COUNT(s.id) sizes
FROM products p
JOIN categories c ON c.id = p.category_id
LEFT JOIN restaurant_menu_sizes s ON s.product_id = p.id
WHERE COALESCE(p.is_ingredient,false)=false
GROUP BY c.name
ORDER BY c.name;
`;

const remote = `docker exec -i flame9-db-1 psql -U postgres -d postgres`;
const c = new Client();
c.on("ready", () => {
  c.exec(remote, (err, stream) => {
    if (err) {
      console.error(err);
      process.exit(1);
    }
    stream.on("data", (d) => process.stdout.write(d));
    stream.stderr.on("data", (d) => process.stderr.write(d));
    stream.on("close", (code) => process.exit(code ?? 0));
    stream.end(sql);
  });
});
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });
