@must-fail
Feature: Assertions on the mail that must fail
  Each scenario asserts something that is not true of the mail the demo sends. Its last step must fail with the message
  its description announces, and a hint. tests/check-must-fail.js runs them.

  Background:
    Given I am on "/forgot-password"
    When I fill in "Email address" with "editor@example.com"
    And I press "Send me a link"

  Scenario: An email that never arrives
    Fails with: No email to nobody@example.org arrived in
    When I open the newest email to "nobody@example.org"

  Scenario: An email with another subject
    Fails with: No email to editor@example.com with the subject "Welcome" arrived in
    Then an email to "editor" with the subject "Welcome" should arrive

  Scenario: An email that arrives, said not to
    Fails with: An email to editor@example.com arrived during the scenario.
    Then no email to "editor@example.com" should arrive

  Scenario: Too many emails counted
    Fails with: 1 of the 2 emails to editor@example.com arrived in
    Then 2 emails to "editor@example.com" should have arrived

  Scenario: An address that is not one, nor an account
    Fails with: "nobody" is not an address, nor an account of the users registry with an email.
    Then an email to "nobody" should arrive

  Scenario: A step about the email before one was opened
    Fails with: No email is open in this scenario.
    Then the email subject should be "Reset your password"

  Scenario: The wrong subject
    Fails with: The email subject does not read "Welcome".
    When I open the newest email to "editor"
    Then the email subject should be "Welcome"

  Scenario: The wrong sender
    Fails with: The email is not from "admin@example.org".
    When I open the newest email to "editor"
    Then the email should be from "admin@example.org"

  Scenario: Not copied
    Fails with: copy@example.org is not in the Cc of the email.
    When I open the newest email to "editor"
    Then the email should be copied to "copy@example.org"

  Scenario: No Reply-To
    Fails with: An answer to the email does not go to "reports@example.org".
    When I open the newest email to "editor"
    Then the email should reply to "reports@example.org"

  Scenario: Words the email does not have
    Fails with: The email body does not contain "Welcome aboard".
    When I open the newest email to "editor"
    Then the email body should contain "Welcome aboard"

  Scenario: A text email said to be HTML only
    Fails with: The email does not have an HTML part only.
    When I open the newest email to "editor"
    Then the email should have an HTML part only

  Scenario: A header with another value
    Fails with: The email header "X-Webship-Demo" does not read "sign-up".
    When I open the newest email to "editor"
    Then the email header "X-Webship-Demo" should be "sign-up"

  Scenario: A header the email does not have
    Fails with: The email does not have the header "List-Unsubscribe".
    When I open the newest email to "editor"
    Then the email should have the header "List-Unsubscribe"

  Scenario: A link the email does not have
    Fails with: The email does not have a link "Unsubscribe".
    When I open the newest email to "editor"
    Then the email should have a link "Unsubscribe"

  Scenario: Following a link the email does not have
    Fails with: The email has no link to "/unsubscribe".
    When I open the newest email to "editor"
    And I follow the link to "/unsubscribe" in the email

  Scenario: A code the email does not have
    Fails with: The email has no 6-digit code.
    When I open the newest email to "editor"
    Then the email should contain a 6-digit code

  Scenario: Files the email does not carry
    Fails with: The email carries 0 files, not 2.
    When I open the newest email to "editor"
    Then the email should have 2 attachments

  Scenario: A file the email does not carry
    Fails with: The email does not carry the file "report.pdf".
    When I open the newest email to "editor"
    Then the email should have the attachment "report.pdf"
