"""Checked challenges for the peer teaching test. test_peer.py runs the Python and SQL code.

The prepared question is also shown without the code, so it has to make sense alone.
"""

TRACKS = {
    "web": ({"en": "Frontend", "hi": "फ्रंटएंड"}, {"en": "Backend", "hi": "बैकएंड"}),
    "python": ({"en": "Python basics", "hi": "Python बेसिक्स"}, {"en": "Python basics", "hi": "Python बेसिक्स"}),
    "data": ({"en": "Python", "hi": "Python"}, {"en": "SQL", "hi": "SQL"}),
}


def _item(title, task, code, points, question):
    return {"title": dict(zip(("en", "hi"), title)), "task": dict(zip(("en", "hi"), task)), "code": code,
            "points": points, "question": dict(zip(("en", "hi"), question))}


FRONTEND = [
    _item(
        ("The table that is always 3", "हर बार टेबल 3"),
        ("A restaurant screen should print Table 0, Table 1 and Table 2. It prints Table 3 three times. "
         "Explain why this happens and how you would fix it.",
         "रेस्टोरेंट की स्क्रीन पर Table 0, Table 1 और Table 2 आना चाहिए। लेकिन तीन बार Table 3 आता है। "
         "समझाइए कि ऐसा क्यों होता है और आप इसे कैसे ठीक करेंगे।"),
        'for (var i = 0; i < 3; i++) {\n  setTimeout(() => console.log("Table " + i), 100);\n}\n',
        ["The functions inside setTimeout run only after the whole loop has finished.",
         "var makes one single i, and all three functions share it.",
         "The loop stops when i becomes 3, so 3 is the value every function reads.",
         "Using let gives each turn of the loop its own i, so each function keeps its own number."],
        ("In the restaurant code, if the wait is changed from 100 to 0 milliseconds, what will be printed? Why?",
         "रेस्टोरेंट वाले कोड में अगर इंतज़ार 100 की जगह 0 मिलीसेकंड कर दें, तो क्या प्रिंट होगा? क्यों?"),
    ),
    _item(
        ("Add three, get one", "तीन जोड़े, एक मिला"),
        ("In a shopping app built with React, the Add 3 button should put three items in the cart. "
         "One click on an empty cart shows 1, not 3. Explain why and how you would fix it.",
         "React से बने शॉपिंग ऐप में Add 3 बटन को कार्ट में तीन चीज़ें जोड़नी चाहिए। "
         "खाली कार्ट पर एक क्लिक करने से 3 नहीं, 1 दिखता है। समझाइए कि ऐसा क्यों होता है और आप इसे कैसे ठीक करेंगे।"),
        "function Cart() {\n  const [count, setCount] = useState(0);\n  function addThree() {\n"
        "    setCount(count + 1);\n    setCount(count + 1);\n    setCount(count + 1);\n  }\n"
        "  return <button onClick={addThree}>Add 3 ({count})</button>;\n}\n",
        ["Inside one click, count keeps the same old value, 0, in all three lines.",
         "So each line asks React for the same result, 1, and the calls do not add up.",
         "setCount does not change count at once; it asks React to draw the component again with a new value.",
         "Passing a function, setCount(c => c + 1), works because each call gets the latest waiting value."],
        ("In the Add 3 button, if we print count just after the three setCount lines, what will the first click print? Why?",
         "Add 3 बटन में अगर तीनों setCount लाइनों के ठीक बाद count प्रिंट करें, तो पहले क्लिक पर क्या प्रिंट होगा? क्यों?"),
    ),
    _item(
        ("Old results in the search box", "सर्च में पुराने नतीजे"),
        ("A student types \"sho\" and quickly completes it to \"shoes\". The box says \"shoes\", but sometimes the "
         "screen ends up with the results for \"sho\". Explain how this can happen and how you would fix it.",
         "एक छात्र \"sho\" लिखता है और जल्दी से उसे \"shoes\" कर देता है। बॉक्स में \"shoes\" है, लेकिन कभी-कभी "
         "स्क्रीन पर \"sho\" के नतीजे रह जाते हैं। समझाइए कि ऐसा कैसे हो सकता है और आप इसे कैसे ठीक करेंगे।"),
        'input.oninput = async () => {\n  const reply = await fetch("/api/search?q=" + input.value);\n'
        "  show(await reply.json());\n};\n",
        ["Every change in the box starts its own request, and an older request keeps running.",
         "Replies can come back in a different order from the order the requests were sent.",
         "Whichever reply comes last replaces the screen, because the code never checks which text it belongs to.",
         "The fix is to cancel the older request, or ignore a reply that does not match the current text."],
        ("If the search box waits 300 milliseconds after typing stops before it searches, is the old results problem fully gone? Why?",
         "अगर सर्च बॉक्स टाइपिंग रुकने के 300 मिलीसेकंड बाद खोजे, तो क्या पुराने नतीजों की समस्या पूरी तरह खत्म हो जाएगी? क्यों?"),
    ),
]

BACKEND = [
    _item(
        ("One seat, two tickets", "एक सीट, दो टिकट"),
        ("A cinema had one seat left. Two people pressed Book at almost the same moment and both got a ticket. "
         "Explain how this code allows it and how you would fix it.",
         "सिनेमा हॉल में एक ही सीट बची थी। दो लोगों ने लगभग एक साथ Book दबाया और दोनों को टिकट मिल गया। "
         "समझाइए कि यह कोड ऐसा कैसे होने देता है और आप इसे कैसे ठीक करेंगे।"),
        'app.post("/book", async (req, res) => {\n  const show = await db.getShow(req.body.showId);\n'
        "  if (show.seatsLeft > 0) {\n    await db.setSeats(show.id, show.seatsLeft - 1);\n"
        '    res.send("Booked");\n  } else {\n    res.send("Sold out");\n  }\n});\n',
        ["Both requests can read the seat count before either of them saves the new one, so both see 1.",
         "Checking the seat and reducing it are two separate steps, and another request can run in between.",
         "The database should check and reduce in one step, for example an UPDATE with seats_left > 0, or lock the row.",
         "The code must look at whether that update really changed a row before it says Booked."],
        ("The cinema site now runs on two servers. Will a lock kept in the memory of one server stop double booking? Why?",
         "सिनेमा की साइट अब दो सर्वर पर चलती है। क्या एक सर्वर की मेमोरी में रखा लॉक डबल बुकिंग रोक पाएगा? क्यों?"),
    ),
    _item(
        ("Charged twice", "दो बार पैसे कटे"),
        ("A customer pays 500 rupees on a weak network. The app gets no reply, so it sends the payment again. "
         "The customer is charged 1000. Explain why and how the app and server should be changed.",
         "एक ग्राहक कमज़ोर नेटवर्क पर 500 रुपये देता है। ऐप को जवाब नहीं मिलता, इसलिए वह पेमेंट दोबारा भेजता है। "
         "ग्राहक के 1000 रुपये कट जाते हैं। समझाइए कि ऐसा क्यों हुआ और ऐप और सर्वर में क्या बदलना चाहिए।"),
        'app.post("/pay", async (req, res) => {\n  await bank.charge(req.body.card, req.body.amount);\n'
        '  await db.savePayment(req.body);\n  res.send("Paid");\n});\n',
        ["No reply does not mean the payment failed; the server may have finished and only the reply was lost.",
         "The server cannot tell a retry from a new payment, because both requests look the same.",
         "The app should send one unique id for the payment and use the same id in every retry.",
         "The server should remember the id, and for a repeated id return the first result without charging again."],
        ("Should the server refuse a second payment of the same amount from the same person within one minute? Why or why not?",
         "क्या सर्वर को एक मिनट के अंदर उसी व्यक्ति से उतनी ही रकम का दूसरा पेमेंट मना कर देना चाहिए? क्यों या क्यों नहीं?"),
    ),
    _item(
        ("Someone else's order", "किसी और का ऑर्डर"),
        ("A logged-in customer opens /orders/1041. She changes the number to 1042 and sees a stranger's order and "
         "address. Explain what is wrong in this code and how you would fix it.",
         "लॉग इन की हुई एक ग्राहक /orders/1041 खोलती है। वह नंबर बदलकर 1042 करती है और उसे किसी अनजान व्यक्ति का "
         "ऑर्डर और पता दिख जाता है। समझाइए कि इस कोड में क्या गलत है और आप इसे कैसे ठीक करेंगे।"),
        'app.get("/orders/:id", requireLogin, async (req, res) => {\n'
        "  const order = await db.findOrder(req.params.id);\n  res.json(order);\n});\n",
        ["requireLogin only checks that someone is logged in, not that this order belongs to them.",
         "The id comes from the browser, where anyone can change it, so the server must not trust it.",
         "The server must compare the owner of the order with the logged-in user before it sends anything.",
         "Other routes that use an order id, such as cancel or edit, need the same check."],
        ("If the shop replaces order numbers with long random codes, is the problem of seeing other people's orders solved? Why?",
         "अगर दुकान ऑर्डर नंबर की जगह लंबे रैंडम कोड लगा दे, तो क्या दूसरों के ऑर्डर दिखने की समस्या हल हो जाएगी? क्यों?"),
    ),
]

PYTHON = [
    _item(
        ("The cart that remembers", "पुराना सामान याद रखने वाला कार्ट"),
        ("Every customer should start with an empty cart. The first customer buys a pen, the second buys a book, "
         "but the second cart has both. Explain why and how you would fix it.",
         "हर ग्राहक का कार्ट खाली शुरू होना चाहिए। पहला ग्राहक पेन लेता है, दूसरा किताब, "
         "लेकिन दूसरे कार्ट में दोनों चीज़ें हैं। समझाइए कि ऐसा क्यों होता है और आप इसे कैसे ठीक करेंगे।"),
        'def add_item(item, cart=[]):\n    cart.append(item)\n    return cart\n\n'
        'print(add_item("pen"))   # [\'pen\']\nprint(add_item("book"))  # [\'pen\', \'book\']\n',
        ["The default list is made only once, when Python reads the def line, not on every call.",
         "Every call that does not pass a cart uses that same one list.",
         "append changes that list itself, so the pen is still there in the next call.",
         "The fix is to use None as the default and make a new list inside the function."],
        ("In the cart function, if the first customer passes their own list, will their item appear in the next customer's cart? Why?",
         "कार्ट वाले फ़ंक्शन में अगर पहला ग्राहक अपनी खुद की लिस्ट दे, तो क्या उसका सामान अगले ग्राहक के कार्ट में दिखेगा? क्यों?"),
    ),
    _item(
        ("One failing mark stays", "एक फ़ेल नंबर बच गया"),
        ("This code should remove every mark below 33. It removes 20 but leaves 15 in the list. "
         "Explain step by step why this happens and how you would fix it.",
         "इस कोड को 33 से कम वाला हर नंबर हटाना चाहिए। यह 20 हटा देता है, लेकिन 15 लिस्ट में रह जाता है। "
         "एक-एक कदम करके समझाइए कि ऐसा क्यों होता है और आप इसे कैसे ठीक करेंगे।"),
        "marks = [35, 20, 15, 60]\nfor m in marks:\n    if m < 33:\n        marks.remove(m)\nprint(marks)  # [35, 15, 60]\n",
        ["The for loop moves through the list by position: first, second, third.",
         "When 20 is removed, every later item moves one place to the left, so 15 takes the place of 20.",
         "The loop then goes to the next position, so it never looks at 15.",
         "The fix is to build a new list of the marks to keep, or to loop over a copy."],
        ("Give a list of marks where this same removing code would give the correct answer. Why does it work there?",
         "नंबरों की ऐसी लिस्ट बताइए जिस पर यही हटाने वाला कोड सही जवाब दे। वहाँ यह क्यों चल जाता है?"),
    ),
    _item(
        ("The copy that changes the original", "कॉपी बदली, असली भी बदल गया"),
        ("A teacher copies week 1 attendance to start week 2. She sets Asha's days to 0 in week 2, and week 1 also "
         "becomes 0. Explain why and how you would fix it.",
         "एक टीचर हफ़्ता 2 शुरू करने के लिए हफ़्ता 1 की हाज़िरी कॉपी करती हैं। वे हफ़्ता 2 में आशा के दिन 0 करती हैं, "
         "और हफ़्ता 1 में भी 0 हो जाता है। समझाइए कि ऐसा क्यों होता है और आप इसे कैसे ठीक करेंगे।"),
        'week1 = [["Asha", 5], ["Ravi", 3]]\nweek2 = week1.copy()\nweek2[0][1] = 0\nprint(week1[0])  # [\'Asha\', 0]\n',
        ["copy() makes a new outer list only.",
         "The small lists inside are not copied; week1 and week2 both point to the same ones.",
         "Changing a value inside a shared small list is therefore seen from both weeks.",
         "The fix is copy.deepcopy, or making a new small list for each student."],
        ("In the attendance code, if a new student is added to week 2 with append, will week 1 also get that student? Why?",
         "हाज़िरी वाले कोड में अगर append से हफ़्ता 2 में नया छात्र जोड़ें, तो क्या वह हफ़्ता 1 में भी आ जाएगा? क्यों?"),
    ),
]

SQL = [
    _item(
        ("Customers missing from the report", "रिपोर्ट से गायब ग्राहक"),
        ("A shop wants every customer with the number of delivered orders, and 0 for those with none. "
         "Customers with no orders are missing from the result. Explain why and how you would fix it.",
         "एक दुकान को हर ग्राहक के डिलीवर हुए ऑर्डर की गिनती चाहिए, और जिनका कोई नहीं उनके लिए 0। "
         "लेकिन बिना ऑर्डर वाले ग्राहक नतीजे में नहीं आते। समझाइए कि ऐसा क्यों होता है और आप इसे कैसे ठीक करेंगे।"),
        "SELECT c.name, COUNT(o.id) AS delivered\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.id\n"
        "WHERE o.status = 'delivered'\nGROUP BY c.id, c.name;\n",
        ["LEFT JOIN does keep a customer with no orders, with NULL in the order columns.",
         "WHERE runs after the join, on those joined rows.",
         "NULL = 'delivered' is not true, so WHERE throws those customers away again.",
         "The status condition belongs in the ON part, so it limits the orders and not the customers."],
        ("Suppose the customer report is fixed. If COUNT(o.id) is then changed to COUNT(*), what number will a customer with no orders show? Why?",
         "मान लीजिए ग्राहक वाली रिपोर्ट ठीक हो गई। अब COUNT(o.id) को COUNT(*) कर दें, तो बिना ऑर्डर वाले ग्राहक के आगे कौन सी संख्या आएगी? क्यों?"),
    ),
    _item(
        ("Nobody left to remind", "याद दिलाने को कोई नहीं"),
        ("A college wants the students who have not paid the fee. Ravi and Meena have not paid, but the query "
         "returns no rows at all. Explain why and how you would fix it.",
         "एक कॉलेज को उन छात्रों के नाम चाहिए जिन्होंने फ़ीस नहीं दी। रवि और मीना ने फ़ीस नहीं दी, लेकिन क्वेरी "
         "एक भी पंक्ति नहीं देती। समझाइए कि ऐसा क्यों होता है और आप इसे कैसे ठीक करेंगे।"),
        "-- students: (1, Asha), (2, Ravi), (3, Meena)\n-- payments.student_id: 1, NULL\nSELECT name FROM students\n"
        "WHERE id NOT IN (SELECT student_id FROM payments);\n",
        ["NULL means the value is not known, so comparing an id with NULL gives unknown, not true or false.",
         "NOT IN is true only when the id is surely different from every value in the list.",
         "One NULL in the list means that can never be sure, so no student passes the filter.",
         "The fix is to leave out NULLs inside the subquery, or to use NOT EXISTS."],
        ("With the same fee data, if we ask for students who have paid by using IN, will that result also be empty? Why?",
         "फ़ीस के इसी डेटा में अगर IN लगाकर फ़ीस दे चुके छात्र पूछें, तो क्या वह नतीजा भी खाली आएगा? क्यों?"),
    ),
    _item(
        ("The total that doubled", "दोगुना हो गया टोटल"),
        ("Order 1 has two items and one payment of 500 rupees. The report says 1000 rupees were paid. "
         "Explain where the extra 500 comes from and how you would fix the query.",
         "ऑर्डर 1 में दो चीज़ें हैं और 500 रुपये का एक पेमेंट है। रिपोर्ट कहती है कि 1000 रुपये मिले। "
         "समझाइए कि ये 500 ज़्यादा कहाँ से आए और आप क्वेरी कैसे ठीक करेंगे।"),
        "SELECT o.id, SUM(p.amount) AS paid\nFROM orders o\nJOIN items i ON i.order_id = o.id\n"
        "JOIN payments p ON p.order_id = o.id\nGROUP BY o.id;\n",
        ["The join makes one row for every matching pair of an item and a payment.",
         "So the single payment appears twice, once beside each item.",
         "SUM works on the joined rows, so it adds the same payment again.",
         "The fix is to total the payments separately before joining, or not to join items at all."],
        ("In the payment report, an order has three items and two payments of 100 rupees each. What total will it show? Why?",
         "पेमेंट वाली रिपोर्ट में एक ऑर्डर की तीन चीज़ें हैं और 100-100 रुपये के दो पेमेंट हैं। कितना टोटल दिखेगा? क्यों?"),
    ),
]

# Short and simple, for a first discussion. Each student of a pair gets one from a different list.
BASICS_A = [
    _item(
        ("Two plus three is 23", "दो और तीन मिलकर 23"),
        ("This program should add two numbers. For 2 and 3 it prints 23, not 5. Explain why and how you would fix it.",
         "इस प्रोग्राम को दो नंबर जोड़ने चाहिए। 2 और 3 देने पर 5 नहीं, 23 आता है। समझाइए कि ऐसा क्यों होता है और आप इसे कैसे ठीक करेंगे।"),
        'a = input("First number: ")\nb = input("Second number: ")\nprint(a + b)\n',
        ["input() always gives text (a string), even when the user types a number.",
         "With two strings, + joins them, so 2 and 3 become 23.",
         "Changing the inputs to numbers with int() makes + add them, giving 5."],
        ("In the program that adds two numbers, what happens if the user types hello and the code uses int? Why?",
         "दो नंबर जोड़ने वाले प्रोग्राम में अगर कोड int इस्तेमाल करे और यूज़र hello लिख दे, तो क्या होगा? क्यों?"),
    ),
    _item(
        ("The missing five", "पाँच गायब है"),
        ("This loop should print the numbers from 1 to 5. It stops at 4. Explain why and how you would fix it.",
         "इस लूप को 1 से 5 तक के नंबर प्रिंट करने चाहिए। यह 4 पर रुक जाता है। समझाइए कि ऐसा क्यों होता है और आप इसे कैसे ठीक करेंगे।"),
        "for number in range(1, 5):\n    print(number)\n",
        ["range(1, 5) starts at 1.",
         "The end value of range is not included, so the last number is 4.",
         "Writing range(1, 6) makes the loop print 5 as well."],
        ("For the loop that prints numbers, what would range(5) with only one value print? Why?",
         "नंबर प्रिंट करने वाले लूप में अगर सिर्फ़ range(5) लिखें, तो क्या प्रिंट होगा? क्यों?"),
    ),
    _item(
        ("The wrong average", "गलत एवरेज"),
        ("The marks are 60 and 80, so the average should be 70. The program prints 100. Explain why and how you would fix it.",
         "मार्क्स 60 और 80 हैं, इसलिए एवरेज 70 होना चाहिए। प्रोग्राम 100 प्रिंट करता है। समझाइए कि ऐसा क्यों होता है और आप इसे कैसे ठीक करेंगे।"),
        "maths = 60\nscience = 80\naverage = maths + science / 2\nprint(average)\n",
        ["Python divides before it adds.",
         "So only science is divided by 2, and 60 + 40 gives 100.",
         "Brackets make the addition happen first: (maths + science) / 2 gives 70."],
        ("In the average program, what has to change if a third subject is added? Why?",
         "एवरेज वाले प्रोग्राम में अगर तीसरा सब्जेक्ट जोड़ें, तो क्या-क्या बदलना होगा? क्यों?"),
    ),
]

BASICS_B = [
    _item(
        ("Exactly 40, but failed", "पूरे 40, फिर भी फेल"),
        ("The pass mark is 40. A student with exactly 40 sees Fail. Explain why and how you would fix it.",
         "पास होने के लिए 40 मार्क्स चाहिए। पूरे 40 लाने वाले छात्र को Fail दिखता है। समझाइए कि ऐसा क्यों होता है और आप इसे कैसे ठीक करेंगे।"),
        'marks = 40\nif marks > 40:\n    print("Pass")\nelse:\n    print("Fail")\n',
        ["The sign > means more than, so 40 > 40 is False.",
         "When the condition is False, Python runs the else part and prints Fail.",
         "Using >= (more than or equal to) lets exactly 40 pass."],
        ("In the pass mark program, which three marks would you try to be sure that the fix works? Why those?",
         "पास-फेल वाले प्रोग्राम में सुधार जाँचने के लिए आप कौन से तीन मार्क्स डालकर देखेंगे? वही क्यों?"),
    ),
    _item(
        ("The total that stops too soon", "टोटल जो जल्दी रुक जाता है"),
        ("This function should add all the prices, which make 60. It gives 10. Explain why and how you would fix it.",
         "इस फ़ंक्शन को सारी कीमतें जोड़नी चाहिए, जिनका टोटल 60 है। यह 10 देता है। समझाइए कि ऐसा क्यों होता है और आप इसे कैसे ठीक करेंगे।"),
        "def total(prices):\n    result = 0\n    for price in prices:\n        result = result + price\n        return result\n\nprint(total([10, 20, 30]))\n",
        ["return ends the function at once.",
         "It is indented inside the loop, so the function ends after the first price, 10.",
         "Moving return to the left, in line with for, lets the loop finish first and gives 60."],
        ("In the function that adds prices, what would it give for an empty list before and after the fix? Why?",
         "कीमतें जोड़ने वाले फ़ंक्शन को खाली लिस्ट दें, तो सुधार से पहले और बाद में क्या मिलेगा? क्यों?"),
    ),
    _item(
        ("The answer is None", "जवाब None आता है"),
        ("This function should give the double of a number. The last line prints None. Explain why and how you would fix it.",
         "इस फ़ंक्शन को नंबर का दोगुना देना चाहिए। आखिरी लाइन None प्रिंट करती है। समझाइए कि ऐसा क्यों होता है और आप इसे कैसे ठीक करेंगे।"),
        "def double(number):\n    answer = number * 2\n\nresult = double(5)\nprint(result)\n",
        ["The function works out the answer but never returns it.",
         "A function without return gives back None, so result holds None.",
         "Adding return answer at the end of the function makes it print 10."],
        ("In the function that doubles a number, what is the difference between writing print(answer) and return answer inside it?",
         "नंबर को दोगुना करने वाले फ़ंक्शन के अंदर print(answer) और return answer लिखने में क्या फ़र्क है?"),
    ),
]

BANK = {"web": (FRONTEND, BACKEND), "python": (BASICS_A, BASICS_B), "data": (PYTHON, SQL)}
