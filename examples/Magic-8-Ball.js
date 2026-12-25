function readLine(prompt) {
    if (prompt) WScript.StdOut.Write(prompt);
    try {
        return WScript.StdIn.ReadLine();
    } catch (error) {
        return null;
    }
}

function main() {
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

    while (true) {
        const query = readLine("Ask the magic 8 ball a question: (press enter to quit)");
        if (query === null || query === "") break;

        // The Python used randint(1, 8) to index this 0-7 list: index 8 crashed
        // about one time in eight, and index 0 was never reached.
        const answer = answers[Math.floor(Math.random() * answers.length)];
        WScript.StdOut.WriteLine(answer);
    }
}

main();
