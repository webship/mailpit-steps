@must-fail
Feature: Assertions on files, links and the inbox that must fail
  Each scenario asserts something that is not true. Its last step must fail with the message its description announces,
  and a hint. tests/check-must-fail.js runs them.

  Scenario: A file of another type
    Fails with: The attachment "notes.txt" is not of the type "application/pdf".
    Given I am on "/report"
    When I fill in "Email address" with "visitor@example.org"
    And I check "Notes (text)"
    And I press "Send the report"
    And I open the newest email to "visitor@example.org"
    Then the attachment "notes.txt" should be of the type "application/pdf"

  Scenario: Words a file does not hold
    Fails with: The attachment "notes.txt" does not contain "Visits: 0".
    Given I am on "/report"
    When I fill in "Email address" with "visitor@example.org"
    And I check "Notes (text)"
    And I press "Send the report"
    And I open the newest email to "visitor@example.org"
    Then the attachment "notes.txt" should contain "Visits: 0"

  Scenario: A file that is not the same
    Fails with: The attachment "notes.txt" is not the same as the file "report.pdf".
    Given I am on "/report"
    When I fill in "Email address" with "visitor@example.org"
    And I check "Notes (text)"
    And I press "Send the report"
    And I open the newest email to "visitor@example.org"
    Then the attachment "notes.txt" should be the same as the file "report.pdf"

  Scenario: A code typed into a field the page does not have
    Fails with: There is no field "Verification code" on the page to type the code into.
    Given I am on "/login-code"
    When I fill in "Email address" with "visitor@example.org"
    And I press "Send me a code"
    And I open the newest email to "visitor@example.org"
    And I fill in "Verification code" with the code from the email

  Scenario: An email the inbox does not list
    Fails with: The inbox does not list the email "Welcome aboard".
    Given I am on "/login-code"
    When I fill in "Email address" with "visitor@example.org"
    And I press "Send me a code"
    And I go to the inbox
    Then the inbox should list the email "Welcome aboard"

  Scenario: A view the email does not have
    Fails with: The email has no "HTML Check" view.
    Given I am on "/login-code"
    When I fill in "Email address" with "visitor@example.org"
    And I press "Send me a code"
    And I open the newest email to "visitor@example.org"
    And I open the email in the inbox
    And I switch to the "HTML Check" view of the email

  Scenario: Words the view does not show
    Fails with: The view of the email does not show "Welcome aboard".
    Given I am on "/login-code"
    When I fill in "Email address" with "visitor@example.org"
    And I press "Send me a code"
    And I open the newest email to "visitor@example.org"
    And I open the email in the inbox
    Then the email view should show "Welcome aboard"

  Scenario: A line of the header table the email does not have
    Fails with: The opened email has no "Cc" line.
    Given I am on "/login-code"
    When I fill in "Email address" with "visitor@example.org"
    And I press "Send me a code"
    And I open the newest email to "visitor@example.org"
    And I open the email in the inbox
    Then the "Cc" of the opened email should show "copy@example.org"
