@mail @inbox
Feature: The web inbox of the mail catcher
  As a tester of a site
  I want to look at the mail in the catcher's own inbox
  So that I see what a person would see, and can empty it

  Background:
    Given the inbox is empty

  Scenario: The inbox lists the new mail and opens an email with its views
    Given I am on "/forgot-password"
    When I fill in "Email address" with "editor@example.com"
    And I press "Send me a link"
    And I go to "/sign-up"
    And I fill in "Name" with "Visitor Test"
    And I fill in "Email address" with "visitor@example.org"
    And I press "Create my account"
    And I go to the inbox
    Then the inbox should list the email "Reset your password"
    And the inbox should list the email "Confirm your address"
    And the inbox should list 2 emails
    And the inbox should show 2 unread emails
    When I open the email "Reset your password" in the inbox
    Then the "Subject" of the opened email should show "Reset your password"
    And the "To" of the opened email should show "editor@example.com"
    And the "From" of the opened email should show "Webship Mail Demo"
    And the email view should show "Reset my password"
    When I switch to the "Text" view of the email
    Then the email view should show "To choose a new password, open this link:"
    When I switch to the "Headers" view of the email
    Then the email view should show "X-Webship-Demo"
    When I go to the inbox
    Then the inbox should show 1 unread email

  Scenario: A search narrows the list
    Given I am on "/forgot-password"
    When I fill in "Email address" with "editor@example.com"
    And I press "Send me a link"
    And I go to "/login-code"
    And I fill in "Email address" with "visitor@example.org"
    And I press "Send me a code"
    And I go to the inbox
    And I search the inbox for "to:editor@example.com"
    Then the inbox should list the email "Reset your password"
    And the inbox should not list the email "Your login code"
    And the inbox should list one email

  Scenario: The email a step opened, shown in the inbox with its files
    Given I am on "/report"
    When I fill in "Email address" with "visitor@example.org"
    And I check "Notes (text)"
    And I press "Send the report"
    And I open the newest email to "visitor@example.org"
    And I open the email in the inbox
    Then the "Reply-To" of the opened email should show "reports@example.org"
    And the opened email should list the attachment "notes.txt"
    And the opened email should not list the attachment "report.pdf"

  Scenario: Delete all empties the inbox
    Given I am on "/login-code"
    When I fill in "Email address" with "visitor@example.org"
    And I press "Send me a code"
    And I go to the inbox
    Then the inbox should list the email "Your login code"
    When I delete all emails in the inbox
    Then the inbox should list no emails
