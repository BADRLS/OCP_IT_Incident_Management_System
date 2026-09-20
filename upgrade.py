import sqlite3
conn = sqlite3.connect('dist/helpdesk.db')
c = conn.cursor()
c.execute("UPDATE users SET role_id = 2 WHERE email = 'ejjablybadr@gmail.com'")
conn.commit()
print(f"Updated {c.rowcount} rows")
conn.close()
