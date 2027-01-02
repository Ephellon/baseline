function readLine(prompt) {
    if(prompt)
        WScript.StdOut.Write(prompt);

    try {
        return WScript.StdIn.ReadLine();
    } catch {
        return null;
    }
}

(function main() {
    const answers = [
        "It is certain",
        "It is almost certain",
        "It may happen",
        "Ask again later",
        "It may not happen",
        "It is almost uncertain",
        "It wont happen",
        "No",
    ];
    const { length = 0 } = answers;

    WScript.StdOut.WriteLine("Enter a blank line to quit.\n");

    questionnaire: while(true) {
        const query = readLine("Ask the magic 8 ball a question: ").trim();

        if(!query)
            break questionnaire;

        // The Python used randint(1, 8) to index this 0-7 list: index 8 crashed
        // about one time in eight, and index 0 was never reached.
        const answer = answers[Math.random() * length |> Math.floor(%)];

        WScript.StdOut.WriteLine(answer);
    }
})();
