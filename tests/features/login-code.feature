@mail @login-code
Feature: The email of a login code
  As a tester of a site
  I want to read the code a site mails
  So that I can type it where the site asks for it

  Scenario: The code of a plain-text email logs the person in
    Given I am on "/login-code"
    When I fill in "Email address" with "visitor@example.org"
    And I press "Send me a code"
    Then I should see "We sent a code to this address."
    When I open the newest email to "visitor@example.org" with the subject "Your login code"
    Then the email should be plain text only
    And the email should contain a 6-digit code
    And the email should not have a link to "http"
    When I fill in "Code" with the 6-digit code from the email
    And I press "Log in"
    Then I should see "You are logged in as visitor@example.org."

  Scenario: A wrong code is refused
    Given I am on "/login-code"
    When I fill in "Email address" with "visitor@example.org"
    And I press "Send me a code"
    And I open the newest email to "visitor@example.org"
    Then the email should contain a code
    When I fill in "Code" with "000000"
    And I press "Log in"
    Then I should see "The code is not right or has expired."
