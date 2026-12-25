"""Oral tests: a picture, a spoken question about its highlighted parts, and a spoken answer.

A question is said in pieces, each with its own recording, so "this node" and its highlight come
together. Every main question is followed by a cross question on the same picture.
"""
import hearing
import judge0
import peer
import review

SECONDS = 25  # to answer; speech recognition takes 30 at most
MODELS = (review.SARVAM_CHAT, *review.QUICK)  # the free Gemini models are often out of allowance


def _box(name, x, y, text):
    return {"id": name, "x": x, "y": y, "text": text}


def _link(start, end, curved=False):
    return {"from": start, "to": end, "curved": curved}


def _say(en, hi, on=(), link=None):
    piece = {"en": en, "hi": hi, "on": list(on)}
    return piece | {"link": link} if link else piece


LIST = {
    "width": 560, "height": 190,
    "boxes": [_box(name, 70 + 140 * i, 70, str(10 * (i + 1))) for i, name in enumerate("abcd")],
    "links": [_link("a", "b"), _link("b", "c"), _link("c", "d")],
}
CIRCLE = {**LIST, "links": [*LIST["links"], _link("d", "a", True)]}
STACK = {
    "width": 300, "height": 230, "links": [],
    "boxes": [_box("top", 150, 45, "30"), _box("middle", 150, 110, "20"), _box("bottom", 150, 175, "10")],
}
QUEUE = {
    "width": 440, "height": 140, "links": [],
    "boxes": [_box("first", 90, 70, "10"), _box("second", 220, 70, "20"), _box("third", 350, 70, "30")],
}
TREE = {
    "width": 460, "height": 270,
    "boxes": [_box("root", 230, 40, "50"), _box("left", 130, 130, "30"), _box("right", 330, 130, "70"),
              _box("ll", 70, 225, "20"), _box("lr", 190, 225, "40")],
    "links": [_link("root", "left"), _link("root", "right"), _link("left", "ll"), _link("left", "lr")],
}

# (id, picture, what is said, what a right answer must say)
LINKED_LISTS = [
    ("list-kind", LIST, [
        _say("Look at this linked list.", "इस लिंक्ड लिस्ट को देखिए।"),
        _say("If this node", "अगर ये वाला नोड", ["d"]),
        _say("is connected to this node,", "इस वाले नोड से जुड़ जाए,", ["a"], _link("d", "a", True)),
        _say("what kind of linked list will it be, and why?", "तो ये कौन सी लिंक्ड लिस्ट बनेगी, और क्यों?"),
    ], "It becomes a circular linked list. A reason such as 'the last node points back to the first' is welcome but not required. "
       "Saying only singly or doubly linked list is wrong."),
    ("list-loop", CIRCLE, [
        _say("Now suppose your code starts at this node", "अब मान लीजिए आपका कोड इस नोड से शुरू होता है", ["a"]),
        _say("and keeps going to the next node until it finds null. What will happen, and why?",
             "और नल मिलने तक अगले नोड पर जाता रहता है। क्या होगा, और क्यों?"),
    ], "The code never stops (an endless loop), because no node points to null or because the last node leads back to the first."),
    ("list-remove", LIST, [
        _say("This is a simple linked list again.", "ये फिर से एक सिंपल लिंक्ड लिस्ट है।"),
        _say("We want to remove this node.", "हमें ये वाला नोड हटाना है।", ["b"]),
        _say("Which arrow has to change, and where should it point?", "कौन सा ऐरो बदलना होगा, और वो कहाँ जाना चाहिए?"),
    ], "The arrow (next pointer) of the first node, 10, has to point to the third node, 30, that is, the node before the "
       "removed one points to the node after it."),
    ("list-back", LIST, [
        _say("Now you are at this node,", "अब आप इस नोड पर हैं,", ["c"]),
        _say("and you want to go back to this node.", "और आपको वापस इस नोड पर जाना है।", ["b"]),
        _say("What would you add to the list to make that possible?", "ऐसा करने के लिए आप लिस्ट में क्या जोड़ेंगे?"),
    ], "A pointer in each node to the previous node, or saying that it should be a doubly linked list."),
]

STACKS_AND_TREES = [
    ("stack-out", STACK, [
        _say("This is a stack.", "ये एक स्टैक है।"),
        _say("This one was put in first,", "ये सबसे पहले रखा गया था,", ["bottom"]),
        _say("and this one was put in last.", "और ये सबसे बाद में।", ["top"]),
        _say("Which one comes out first, and why?", "सबसे पहले कौन सा बाहर आएगा, और क्यों?"),
    ], "30 comes out first, the one on top or put in last. The reason is last in, first out, or that a stack is open only at the top; "
       "the reason may be short."),
    ("queue-out", QUEUE, [
        _say("Now the same numbers are in a queue.", "अब यही नंबर एक क्यू में हैं।"),
        _say("This one came first,", "ये सबसे पहले आया,", ["first"]),
        _say("and this one came last.", "और ये सबसे बाद में आया।", ["third"]),
        _say("Which one goes out first now, and how is that different from the stack?",
             "अब सबसे पहले कौन सा बाहर जाएगा, और ये स्टैक से अलग कैसे है?"),
    ], "10 goes out first, the one that came first (first in, first out). The difference to a stack may be said in any words, "
       "such as: in a stack the last one goes out first."),
    ("tree-add", TREE, [
        _say("This is a binary search tree.", "ये एक बाइनरी सर्च ट्री है।"),
        _say("We want to add the number 60. On which side of this node will it go, and why?",
             "हमें 60 नंबर जोड़ना है। ये इस नोड के किस तरफ़ जाएगा, और क्यों?", ["right"]),
    ], "On the left side of 70, because 60 is smaller than 70."),
    ("tree-skip", TREE, [
        _say("Now we start here", "अब हम यहाँ से शुरू करते हैं", ["root"]),
        _say("and look for this number.", "और इस नंबर को ढूँढते हैं।", ["lr"]),
        _say("Why do we never have to check this node?", "हमें इस नोड को कभी चेक क्यों नहीं करना पड़ता?", ["right"]),
    ], "Because 40 is smaller than 50, so it can only be on the left side; everything on the right side is bigger than 50."),
]


def make(questions):
    steps = [{
        "id": key, "kind": "oral", "seconds": SECONDS, "visual": picture, "say": said,
        "prompt": {lang: " ".join(piece[lang] for piece in said) for lang in ("en", "hi")},
    } for key, picture, said, _ in questions]
    return "", steps, {key: {"oral": right} for key, _, _, right in questions}


def answer(step: dict, private: dict, audio: str, lang: str) -> dict:
    """What was said, and whether it answers the question. Raises RunnerBusy when nobody can tell."""
    if not audio:
        return {"heard": "", "passed": False}
    heard = hearing.transcribe(audio, lang, mixed=True)["text"].strip()
    if not heard:
        return {"heard": "", "passed": False}
    boxes = {box["id"]: box["text"] for box in step["visual"]["boxes"]}
    shown = [{"words": piece["en"], "highlighted": [boxes[name] for name in piece["on"]]} for piece in step["say"]]
    prompt = (
        "You mark one spoken answer in a beginners' oral test in India. The student saw a picture, heard the question "
        "and answered aloud in English, Hindi or a mix. The answer comes from speech recognition: read words that only "
        "sound alike as the word that was meant. Mark the idea, never the grammar, language or length.\n"
        f"Question, in pieces with the numbers that were highlighted: {shown}\n"
        f"Arrows in the picture: {[(boxes[l['from']], boxes[l['to']]) for l in step['visual']['links']]}\n"
        f"A right answer: {private[step['id']]['oral']}\n"
        + peer._wrap({"answer": heard[:1500]}) +
        "Right only if the student states the main idea of the right answer and does not end on something that contradicts it. "
        "Repeating the question, listing several options or saying 'I don't know' is not right. "
        'Reply as JSON: {"right": true or false}'
    )
    reply = review._ask([{"text": prompt}], MODELS, timeout=8)
    if not isinstance(reply.get("right"), bool):
        reply = review._ask_runware(prompt, timeout=10)
    if not isinstance(reply.get("right"), bool):
        raise judge0.RunnerBusy("The answer could not be checked")
    return {"heard": heard[:500], "passed": reply["right"]}
